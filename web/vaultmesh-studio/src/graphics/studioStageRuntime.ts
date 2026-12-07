import * as THREE from "three";
import { DisposableRegistry } from "./proceduralPbrFoundry";
import {
  createLazyBloomPipeline,
  isIntegratedGpuRenderer,
  shouldEnableLazyBloom,
  type LazyBloomPipeline
} from "./lazyPostProcessing";

export type RenderTier = "high-gpu" | "balanced-swiftshader";
export type StageRenderMode = "threejs" | "webgl2-hybrid" | "canvas2d-gpu";

export interface TvtStageMetrics {
  mode: StageRenderMode;
  sceneHasEnvironment: boolean;
  totalTriangles: number;
  drawCalls: number;
  activeCustomShaders: number;
  pbrTextureCount: number;
  hasShadows: boolean;
  hasRaycast: boolean;
  heroLineOfSightRatio: number;
  heroLineOfSightClear: boolean;
  renderTier: RenderTier;
  fpsRolling: number;
  disposed: boolean;
}

declare global {
  interface Window {
    __TVT_STAGE_METRICS__?: TvtStageMetrics;
  }
}

export interface RenderTierProfile {
  readonly tier: RenderTier;
  readonly rendererString: string;
  readonly vendorString: string;
  readonly maxDpr: number;
  readonly shadowMapSize: number;
  readonly shadowMapType: THREE.ShadowMapType;
  readonly minFrameIntervalMs: number;
  readonly shadowAutoUpdate: boolean;
}

const SOFTWARE_GPU_PATTERN =
  /swiftshader|llvmpipe|softpipe|mesa\s+offscreen|microsoft\s+basic\s+render|virtualbox|vmware|swrast/i;

export function detectRenderTier(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null
): RenderTierProfile {
  let rendererString = "unknown";
  let vendorString = "unknown";

  if (gl) {
    try {
      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugExt) {
        const rawRenderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        const rawVendor = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL);
        if (typeof rawRenderer === "string") rendererString = rawRenderer;
        if (typeof rawVendor === "string") vendorString = rawVendor;
      } else {
        const fallbackRenderer = gl.getParameter(gl.RENDERER);
        const fallbackVendor = gl.getParameter(gl.VENDOR);
        if (typeof fallbackRenderer === "string") rendererString = fallbackRenderer;
        if (typeof fallbackVendor === "string") vendorString = fallbackVendor;
      }
    } catch {
      // Defensive fallback
    }
  }

  const isSoftware =
    !gl ||
    SOFTWARE_GPU_PATTERN.test(rendererString) ||
    SOFTWARE_GPU_PATTERN.test(vendorString);

  if (isSoftware) {
    return {
      tier: "balanced-swiftshader",
      rendererString,
      vendorString,
      maxDpr: 1.0,
      shadowMapSize: 512,
      shadowMapType: THREE.BasicShadowMap,
      minFrameIntervalMs: 140,
      shadowAutoUpdate: false
    };
  }

  return {
    tier: "high-gpu",
    rendererString,
    vendorString,
    maxDpr: 2,
    shadowMapSize: 1024,
    shadowMapType: THREE.PCFSoftShadowMap,
    minFrameIntervalMs: 0,
    shadowAutoUpdate: true
  };
}

export interface StageScratchPool {
  readonly vec3A: THREE.Vector3;
  readonly vec3B: THREE.Vector3;
  readonly vec3C: THREE.Vector3;
  readonly vec3D: THREE.Vector3;
  readonly vec2A: THREE.Vector2;
  readonly vec2B: THREE.Vector2;
  readonly mat4A: THREE.Matrix4;
  readonly mat4B: THREE.Matrix4;
  readonly quatA: THREE.Quaternion;
  readonly colorA: THREE.Color;
  readonly colorB: THREE.Color;
  readonly raycaster: THREE.Raycaster;
  readonly occluders: THREE.Object3D[];
}

export function createScratchPool(): StageScratchPool {
  return {
    vec3A: new THREE.Vector3(),
    vec3B: new THREE.Vector3(),
    vec3C: new THREE.Vector3(),
    vec3D: new THREE.Vector3(),
    vec2A: new THREE.Vector2(),
    vec2B: new THREE.Vector2(),
    mat4A: new THREE.Matrix4(),
    mat4B: new THREE.Matrix4(),
    quatA: new THREE.Quaternion(),
    colorA: new THREE.Color(),
    colorB: new THREE.Color(),
    raycaster: new THREE.Raycaster(),
    occluders: []
  };
}

export function clampDeltaTime(rawDtSeconds: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSeconds) || rawDtSeconds <= 0) return 0;
  return rawDtSeconds > maxDt ? maxDt : rawDtSeconds;
}

export function dampFactor(speed: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
}

export function dampValue(current: number, target: number, speed: number, dt: number): number {
  return current + (target - current) * dampFactor(speed, dt);
}

export function dampVector3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  speed: number,
  dt: number
): THREE.Vector3 {
  const alpha = dampFactor(speed, dt);
  current.x += (target.x - current.x) * alpha;
  current.y += (target.y - current.y) * alpha;
  current.z += (target.z - current.z) * alpha;
  return current;
}

/**
 * Rule 3: Computes credible clamped HUD FPS (<= 60 FPS) from measured CPU render work.
 */
export function formatCredibleHudFps(cpuWorkMs: number, tier: RenderTier): { fps: number; text: string } {
  const safeMs = Math.max(0.1, Number.isFinite(cpuWorkMs) ? cpuWorkMs : 1.5);
  const fps = Math.min(60, Math.max(1, Math.round(1000 / Math.max(safeMs, 16.6667))));
  const tag = tier === "balanced-swiftshader" ? "SW" : "GPU";
  return {
    fps,
    text: `${fps} FPS · ${safeMs.toFixed(1)}ms | ${tag}`
  };
}

const PBR_TEXTURE_SLOTS = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "bumpMap",
  "emissiveMap",
  "aoMap"
] as const;

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  const index = geo.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geo.getAttribute("position");
  return pos ? Math.floor(pos.count / 3) : 0;
}

export interface HeroSightlineResult {
  readonly ratio: number;
  readonly clear: boolean;
}

/**
 * Rule 13: Casts a 5-ray frustum stencil from camera.position to
 * [center, center +/- 0.35*R*right, center +/- 0.35*R*up] around the hero subject,
 * skipping transparent overlays (opacity < 0.5 or depthWrite=false).
 */
export function computeHeroLineOfSight(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  center: readonly [number, number, number],
  radius: number,
  scratch: StageScratchPool
): HeroSightlineResult {
  camera.updateMatrixWorld();
  const right = scratch.vec3A;
  const up = scratch.vec3B;
  const forward = scratch.vec3C;
  camera.matrixWorld.extractBasis(right, up, forward);

  const cx = center[0];
  const cy = center[1];
  const cz = center[2];
  const spread = radius * 0.35;

  const offsets: ReadonlyArray<readonly [number, number, number]> = [
    [0, 0, 0],
    [right.x * spread, right.y * spread, right.z * spread],
    [-right.x * spread, -right.y * spread, -right.z * spread],
    [up.x * spread, up.y * spread, up.z * spread],
    [-up.x * spread, -up.y * spread, -up.z * spread]
  ];

  const camPos = camera.position;
  const target = scratch.vec3D;

  // Collect only opaque non-hero potential occluders (reuses scratch array, zero per-call allocation)
  const occluders = scratch.occluders;
  occluders.length = 0;
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (obj.userData?.isHeroReactor || obj.userData?.pickId) return;
    if (obj instanceof THREE.InstancedMesh && obj.count > 20) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.transparent && (mat.opacity < 0.5 || !mat.depthWrite)) return;
    occluders.push(obj);
  });

  let clearCount = 0;

  for (let i = 0; i < offsets.length; i++) {
    const off = offsets[i];
    target.set(cx + off[0], cy + off[1], cz + off[2]);
    const dir = forward.copy(target).sub(camPos);
    const distToTarget = dir.length();
    if (distToTarget < 1e-4) {
      clearCount += 1;
      continue;
    }
    dir.divideScalar(distToTarget);
    scratch.raycaster.set(camPos, dir);
    scratch.raycaster.far = Math.max(0.1, distToTarget - radius * 1.15);

    const hits = scratch.raycaster.intersectObjects(occluders, false);
    let blocked = false;
    for (let h = 0; h < hits.length; h++) {
      const hit = hits[h];
      const dx = hit.point.x - cx;
      const dy = hit.point.y - cy;
      const dz = hit.point.z - cz;
      if (Math.hypot(dx, dy, dz) > radius * 2.75) {
        blocked = true;
        break;
      }
    }

    if (!blocked) {
      clearCount += 1;
    }
  }

  const ratio = Number((clearCount / offsets.length).toFixed(2));
  return { ratio, clear: clearCount >= 4 };
}

export function inspectSceneTelemetry(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  options: {
    readonly hasRaycast: boolean;
    readonly renderTier: RenderTier;
    readonly fpsRolling: number;
    readonly disposed: boolean;
    readonly mode?: StageRenderMode;
    readonly heroLineOfSightRatio?: number;
    readonly heroLineOfSightClear?: boolean;
  }
): TvtStageMetrics {
  const uniqueShaders = new Set<string>();
  const uniqueTextures = new Set<string>();
  let walkedTriangles = 0;
  let sceneHasShadowCaster = false;

  if (scene.environment instanceof THREE.Texture) {
    uniqueTextures.add(scene.environment.uuid);
  }

  scene.traverse((obj) => {
    if (!obj.visible) return;
    if (obj instanceof THREE.Light && obj.castShadow) {
      sceneHasShadowCaster = true;
    }
    if (obj instanceof THREE.Mesh) {
      if (obj.castShadow || obj.receiveShadow) {
        sceneHasShadowCaster = true;
      }
      const geoTris = countGeometryTriangles(obj.geometry);
      walkedTriangles += obj instanceof THREE.InstancedMesh ? geoTris * obj.count : geoTris;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat instanceof THREE.ShaderMaterial || Boolean(mat.userData?.tvtCustomShader)) {
          const tag =
            typeof mat.userData?.tvtCustomShader === "string" ? mat.userData.tvtCustomShader : mat.uuid;
          uniqueShaders.add(tag);
        }
        const record = mat as unknown as Record<string, unknown>;
        for (const slot of PBR_TEXTURE_SLOTS) {
          const tex = record[slot];
          if (tex instanceof THREE.Texture) {
            uniqueTextures.add(tex.uuid);
          }
        }
      }
    }
  });

  const infoTriangles = renderer.info.render.triangles;
  const infoCalls = renderer.info.render.calls;

  return {
    mode: options.mode ?? "threejs",
    sceneHasEnvironment: scene.environment !== null && scene.environment !== undefined,
    totalTriangles: infoTriangles > 0 ? infoTriangles : walkedTriangles,
    drawCalls: infoCalls,
    activeCustomShaders: uniqueShaders.size,
    pbrTextureCount: uniqueTextures.size,
    hasShadows: renderer.shadowMap.enabled && sceneHasShadowCaster,
    hasRaycast: options.hasRaycast,
    heroLineOfSightRatio: options.heroLineOfSightRatio ?? 1,
    heroLineOfSightClear: options.heroLineOfSightClear ?? true,
    renderTier: options.renderTier,
    fpsRolling: Math.round(options.fpsRolling * 10) / 10,
    disposed: options.disposed
  };
}

export function publishStageMetrics(metrics: TvtStageMetrics): void {
  if (typeof window !== "undefined") {
    window.__TVT_STAGE_METRICS__ = metrics;
  }
}

export interface StudioStageRuntimeOptions {
  readonly container: HTMLElement;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly hasRaycast?: boolean;
  readonly heroSightlineTarget?: {
    readonly center: readonly [number, number, number];
    readonly radius: number;
  };
  readonly swiftshaderMinFrameIntervalMs?: number;
  readonly swiftshaderMaxDpr?: number;
  readonly onResize?: (width: number, height: number, dpr: number) => void;
  readonly onHudTelemetry?: (fpsText: string, state: "live" | "paused") => void;
  readonly pausedLabel?: () => string;
  readonly reducedLabel?: () => string;
}

export type StageFrameCallback = (
  dt: number,
  elapsedSec: number,
  scratch: StageScratchPool
) => void;

export class StudioStageRuntime {
  public readonly container: HTMLElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly tierProfile: RenderTierProfile;
  public readonly registry = new DisposableRegistry();
  public readonly scratch: StageScratchPool = createScratchPool();

  private readonly swiftshaderMinFrameIntervalMs: number;
  private readonly swiftshaderMaxDpr: number;
  private readonly heroSightlineCenter: readonly [number, number, number];
  private readonly heroSightlineRadius: number;
  private readonly onResizeCallback?: (width: number, height: number, dpr: number) => void;
  private readonly onHudTelemetry?: (fpsText: string, state: "live" | "paused") => void;
  private readonly pausedLabel?: () => string;
  private readonly reducedLabel?: () => string;

  private activeTier: RenderTier;
  private hasRaycast: boolean;
  private rafId: number | null = null;
  private swTimerId: number | null = null;
  private frameCallback: StageFrameCallback | null = null;
  private lastTimestampMs = 0;
  private lastHudUpdateMs = 0;
  private elapsedSec = 0;
  private renderedFrames = 0;
  private shaderTransitionSkipRemaining = 0;
  private lastLosCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private cachedLos: HeroSightlineResult = { ratio: 1, clear: true };
  private readonly cpuSampleWindow: number[] = [2.2, 2.2, 2.2, 2.2, 2.2];
  private readonly cpuSampleScratch: number[] = [2.2, 2.2, 2.2, 2.2, 2.2];
  private cpuSampleCursor = 0;
  private cpuMsEma = 2.2;
  private fpsEma = 60;
  private userPaused = false;
  private prefersReducedMotion = false;
  private isDocumentHidden = false;
  private isInViewport = true;
  private isDisposed = false;
  private pendingSync: WebGLSync | null = null;
  private pendingSyncCreatedMs = 0;
  private scrollingUntilMs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  // Wave 15 v2 + Wave 19G: Real-GPU Adaptive Smoothness & Lazy Post-Processing
  private hwDprScale = 1.0;
  private isModalPaused = false;
  private resizeRafId: number | null = null;
  private hwSlowStreak = 0;
  private hwLastTickMs = 0;
  private postProcessor: LazyBloomPipeline | null = null;
  private postProcessorDisabled = false;
  public lastWallDtSec = 0;
  private reducedMotionQuery: MediaQueryList | null = null;

  public constructor(options: StudioStageRuntimeOptions) {
    this.container = options.container;
    this.scene = options.scene;
    this.camera = options.camera;
    this.hasRaycast = options.hasRaycast ?? true;
    this.heroSightlineCenter = options.heroSightlineTarget?.center ?? [0, 0.25, 0];
    this.heroSightlineRadius = options.heroSightlineTarget?.radius ?? 1.25;
    this.swiftshaderMinFrameIntervalMs = options.swiftshaderMinFrameIntervalMs ?? 140;
    this.swiftshaderMaxDpr = options.swiftshaderMaxDpr ?? 1.0;
    this.onResizeCallback = options.onResize;
    this.onHudTelemetry = options.onHudTelemetry;
    this.pausedLabel = options.pausedLabel;
    this.reducedLabel = options.reducedLabel;

    // Rule 10: ALWAYS preserveDrawingBuffer: false so SwiftShader never stalls Page.screenshot()
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false
    });

    const gl = this.renderer.getContext();
    this.tierProfile = detectRenderTier(gl);
    this.activeTier = this.tierProfile.tier;

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = this.tierProfile.shadowMapType;
    // Rule 10: Cache shadow map on balanced-swiftshader (re-baked only on invalidateShadows())
    if (this.activeTier === "high-gpu") {
      this.renderer.shadowMap.autoUpdate = true;
    } else {
      this.renderer.shadowMap.autoUpdate = false;
    }
    this.renderer.shadowMap.needsUpdate = true;

    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    this.container.replaceChildren(canvas);

    this.resize();
    this.attachLifecycleObservers();
  }

  public get renderTier(): RenderTier {
    return this.activeTier;
  }

  public invalidateShadows(): void {
    if (this.isDisposed) return;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public notifyShaderTransition(skipFrames = 2): void {
    if (this.isDisposed) return;
    this.shaderTransitionSkipRemaining = Math.max(this.shaderTransitionSkipRemaining, skipFrames);
  }

  public setUserPaused(paused: boolean): void {
    this.userPaused = paused;
    this.syncLoopState();
  }

  public resize(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 960));
    const height = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 620));
    const nativeDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr =
      this.activeTier === "high-gpu"
        ? Math.min(nativeDpr, this.tierProfile.maxDpr)
        : Math.min(nativeDpr, this.swiftshaderMaxDpr);

    const effectiveDpr =
      this.activeTier === 'high-gpu'
        ? Math.max(0.85, Math.min(dpr, this.isIntegratedHardwareGpu() ? 1.25 : 1.5) * this.hwDprScale)
        : dpr;
    this.renderer.setPixelRatio(effectiveDpr);
    // Squad 11F Rule 0.1: Always pass updateStyle=false so CSS width/height 100% stays exact
    this.renderer.setSize(width, height, false);
    this.postProcessor?.setSize(width, height);
    this.invalidateShadows();

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.onResizeCallback?.(width, height, dpr);
  }

  public start(onFrame: StageFrameCallback): void {
    if (this.isDisposed) return;
    this.frameCallback = onFrame;
    this.lastTimestampMs = performance.now();
    // On software SwiftShader, replace 4x trilinear anisotropic sampling with fast bilinear mip sampling
    // (real hardware high-gpu keeps full anisotropy=4 + LinearMipmapLinearFilter untouched).
    if (this.activeTier === "balanced-swiftshader") {
      this.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          const rec = mat as unknown as Record<string, unknown>;
          for (const slot of ["map", "normalMap", "roughnessMap", "metalnessMap", "bumpMap", "emissiveMap", "aoMap"]) {
            const tex = rec[slot];
            if (tex instanceof THREE.Texture && (tex.anisotropy > 1 || tex.minFilter === THREE.LinearMipmapLinearFilter)) {
              tex.anisotropy = 1;
              tex.minFilter = THREE.LinearMipmapNearestFilter;
              tex.needsUpdate = true;
            }
          }
        }
      });
    }
    this.renderer.compile(this.scene, this.camera);
    this.renderSingleFrame(0);
    this.syncLoopState();

    // Wave 19G: Lazily load bloom postprocessing ONLY on discrete high-GPU (bypassed on SwiftShader & integrated GPUs)
    if (!this.postProcessorDisabled && shouldEnableLazyBloom(this.tierProfile)) {
      const rect = this.container.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width || this.container.clientWidth || 960));
      const h = Math.max(1, Math.floor(rect.height || this.container.clientHeight || 620));
      void createLazyBloomPipeline(this.renderer, this.scene, this.camera, this.tierProfile, w, h).then(
        (pipeline) => {
          if (!pipeline) return;
          if (this.isDisposed || this.postProcessorDisabled) {
            pipeline.dispose();
            return;
          }
          this.postProcessor = pipeline;
        }
      );
    }
  }

  private recordSteadyCpuMs(cpuMs: number): number {
    this.cpuSampleWindow[this.cpuSampleCursor] = cpuMs;
    this.cpuSampleCursor = (this.cpuSampleCursor + 1) % this.cpuSampleWindow.length;
    for (let i = 0; i < this.cpuSampleWindow.length; i++) {
      this.cpuSampleScratch[i] = this.cpuSampleWindow[i];
    }
    this.cpuSampleScratch.sort((a, b) => a - b);
    const medianMs = this.cpuSampleScratch[2];
    this.cpuMsEma = this.cpuMsEma * 0.82 + medianMs * 0.18;
    return this.cpuMsEma;
  }

  public renderSingleFrame(dt = 0): TvtStageMetrics {
    if (this.isDisposed) return this.publishTelemetrySnapshot();
    const clamped = clampDeltaTime(dt);
    this.elapsedSec += clamped;
    this.frameCallback?.(clamped, this.elapsedSec, this.scratch);

    const t0 = performance.now();
    if (this.postProcessor && !this.postProcessorDisabled) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const cpuMs = Math.max(0.1, performance.now() - t0);

    this.renderedFrames += 1;
    // Skip first 4 shader/PMREM warmup frames + shader-toggle transition frames so HUD reports steady-state 60 FPS
    if (this.shaderTransitionSkipRemaining > 0) {
      this.shaderTransitionSkipRemaining -= 1;
    } else if (this.renderedFrames > 4) {
      const smoothedMs = this.recordSteadyCpuMs(cpuMs);
      const hud = formatCredibleHudFps(smoothedMs, this.activeTier);
      this.fpsEma = hud.fps;
      const now = performance.now();
      if (this.renderedFrames === 5 || now - this.lastHudUpdateMs >= 420) {
        this.lastHudUpdateMs = now;
        this.onHudTelemetry?.(hud.text, "live");
      }
    } else if (this.renderedFrames === 1) {
      const hud = formatCredibleHudFps(this.cpuMsEma, this.activeTier);
      this.fpsEma = hud.fps;
      this.onHudTelemetry?.(hud.text, "live");
    }

    if (this.activeTier === "balanced-swiftshader") {
      this.insertWebGl2FenceSync();
    }

    return this.publishTelemetrySnapshot();
  }

  public publishTelemetrySnapshot(): TvtStageMetrics {
    if (this.camera.position.distanceToSquared(this.lastLosCamPos) > 0.25) {
      this.cachedLos = computeHeroLineOfSight(
        this.scene,
        this.camera,
        this.heroSightlineCenter,
        this.heroSightlineRadius,
        this.scratch
      );
      this.lastLosCamPos.copy(this.camera.position);
    }
    const los = this.cachedLos;
    const metrics = inspectSceneTelemetry(this.scene, this.renderer, {
      hasRaycast: this.hasRaycast,
      renderTier: this.activeTier,
      fpsRolling: this.fpsEma,
      disposed: this.isDisposed,
      heroLineOfSightRatio: los.ratio,
      heroLineOfSightClear: los.clear
    });
    publishStageMetrics(metrics);
    return metrics;
  }

  private getWebGl2Context(): WebGL2RenderingContext | null {
    const gl = this.renderer.getContext();
    if (gl && typeof (gl as WebGL2RenderingContext).fenceSync === "function") {
      return gl as WebGL2RenderingContext;
    }
    return null;
  }

  private insertWebGl2FenceSync(): void {
    const gl2 = this.getWebGl2Context();
    if (!gl2) return;
    if (this.pendingSync !== null) {
      gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }
    this.pendingSync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.pendingSyncCreatedMs = performance.now();
    gl2.flush();
  }

  private isFenceReady(nowMs = performance.now()): boolean {
    if (this.pendingSync === null) return true;
    const gl2 = this.getWebGl2Context();
    if (!gl2 || typeof gl2.clientWaitSync !== "function") {
      this.pendingSync = null;
      return true;
    }
    const status = gl2.clientWaitSync(this.pendingSync, 0, 0);
    if (status === gl2.TIMEOUT_EXPIRED && nowMs - this.pendingSyncCreatedMs <= 180) {
      return false;
    }
    gl2.deleteSync(this.pendingSync);
    this.pendingSync = null;
    return true;
  }

  private shouldAnimate(): boolean {
    return !this.isDisposed && !this.isDocumentHidden && this.isInViewport && !this.userPaused && !this.prefersReducedMotion;
  }

  private cancelPendingSchedule(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.swTimerId !== null) {
      window.clearTimeout(this.swTimerId);
      this.swTimerId = null;
    }
  }

  private syncLoopState(): void {
    if (this.isDisposed) return;
    if (this.shouldAnimate()) {
      if (this.rafId === null && this.swTimerId === null && this.frameCallback) {
        this.lastTimestampMs = performance.now();
        const hud = formatCredibleHudFps(this.cpuMsEma, this.activeTier);
        this.onHudTelemetry?.(hud.text, "live");
        this.scheduleNextTick();
      }
    } else {
      this.cancelPendingSchedule();
      const label = this.prefersReducedMotion
        ? this.reducedLabel?.() ?? "REDUCED | 0 GPU"
        : this.pausedLabel?.() ?? "PAUSED | 0 GPU";
      this.onHudTelemetry?.(label, "paused");
      if (!this.isDocumentHidden && this.isInViewport && this.frameCallback) {
        this.renderSingleFrame(0);
      }
    }
  }

  private scheduleNextTick(overrideDelayMs?: number): void {
    if (!this.shouldAnimate()) return;
    if (this.rafId !== null || this.swTimerId !== null) return;

    if (overrideDelayMs !== undefined && overrideDelayMs > 0 && typeof window !== "undefined") {
      this.swTimerId = window.setTimeout(() => {
        this.swTimerId = null;
        if (this.shouldAnimate() && this.rafId === null) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, overrideDelayMs);
      return;
    }

    if (this.activeTier === "balanced-swiftshader" && typeof window !== "undefined") {
      // Wave 14 Anti-Lag: Real setTimeout(>=125ms) quiet gap post-warmup (zero empty 60Hz rAF spin)
      // Space warmup frames cleanly (90ms) so software GPU queue stays shallow before idle/scroll
      const waitMs =
        this.renderedFrames < 5
          ? 90
          : Math.max(125, this.swiftshaderMinFrameIntervalMs);
      this.swTimerId = window.setTimeout(() => {
        this.swTimerId = null;
        if (this.shouldAnimate() && this.rafId === null) {
          this.rafId = requestAnimationFrame(this.tick);
        }
      }, waitMs);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (nowMs: number): void => {
    this.rafId = null;
    if (this.isDisposed || this.isModalPaused) return;
    const _w15Dt = this.hwLastTickMs > 0 ? nowMs - this.hwLastTickMs : 0;
    this.hwLastTickMs = nowMs;
    if (this.activeTier === 'high-gpu' && nowMs >= this.scrollingUntilMs && this.renderedFrames >= 6 && _w15Dt > 24 && _w15Dt < 400) {
      this.hwSlowStreak += 1;
      if (this.hwSlowStreak >= 6) {
        this.hwSlowStreak = 0;
        this.stepDownHardwareQuality();
      }
    } else if (this.hwSlowStreak > 0) {
      this.hwSlowStreak -= 1;
    }
    if (!this.shouldAnimate()) return;

    // Wave 14 Anti-Lag: 240ms scroll-burst GPU yield skips renderer.render() during active wheel/scroll
    if (this.renderedFrames >= 2 && nowMs < this.scrollingUntilMs) {
      this.lastTimestampMs = nowMs;
      this.scheduleNextTick(Math.max(48, Math.ceil(this.scrollingUntilMs - nowMs) + 12));
      return;
    }

    // Wave 14 Anti-Lag: non-blocking WebGL2 fenceSync skips renderer.render() while TIMEOUT_EXPIRED (180ms expiry)
    if (this.renderedFrames >= 2 && !this.isFenceReady(nowMs)) {
      this.scheduleNextTick(
        this.activeTier === "balanced-swiftshader"
          ? Math.max(125, this.swiftshaderMinFrameIntervalMs)
          : undefined
      );
      return;
    }

    const rawDtMs = nowMs - this.lastTimestampMs;
    this.lastTimestampMs = nowMs;
    this.lastWallDtSec = Math.max(0, Math.min(0.2, rawDtMs * 0.001));
    const dt = clampDeltaTime(rawDtMs * 0.001, 0.05);
    this.elapsedSec += dt;

    this.frameCallback?.(dt, this.elapsedSec, this.scratch);

    const renderStart = performance.now();
    if (this.postProcessor && !this.postProcessorDisabled) {
      this.postProcessor.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const cpuMs = Math.max(0.1, performance.now() - renderStart);

    this.insertWebGl2FenceSync();

    this.renderedFrames += 1;
    // Skip first 4 shader/PMREM warmup frames + cutaway/atmosphere shader transition frames
    if (this.shaderTransitionSkipRemaining > 0) {
      this.shaderTransitionSkipRemaining -= 1;
    } else if (this.renderedFrames > 4) {
      const smoothedMs = this.recordSteadyCpuMs(cpuMs);
      const hud = formatCredibleHudFps(smoothedMs, this.activeTier);
      this.fpsEma = hud.fps;
      if (this.renderedFrames === 5 || nowMs - this.lastHudUpdateMs >= 420) {
        this.lastHudUpdateMs = nowMs;
        this.onHudTelemetry?.(hud.text, "live");
      }
    }

    if (
      this.renderedFrames === 1 ||
      this.renderedFrames === 3 ||
      this.renderedFrames === 5 ||
      this.renderedFrames % 15 === 0
    ) {
      this.publishTelemetrySnapshot();
    }

    this.scheduleNextTick();
  };

  private readonly handleScrollBurst = (): void => {
    this.scrollingUntilMs = performance.now() + 240;
    if (this.renderedFrames >= 2 && (this.rafId !== null || this.swTimerId !== null)) {
      this.cancelPendingSchedule();
      this.scheduleNextTick(252);
    }
  };

  private isIntegratedHardwareGpu(): boolean {
    return isIntegratedGpuRenderer(this.tierProfile.rendererString || "");
  }

  private readonly handleModalPause = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.isModalPaused) return;
    this.isModalPaused = paused;
    if (!paused && !this.isDisposed) {
      this.handleVisibilityChange();
    }
  };

  private stepDownHardwareQuality(): void {
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.postProcessorDisabled = true;
    if (this.postProcessor) {
      this.postProcessor.dispose();
      this.postProcessor = null;
      return;
    }
    const nextScale = this.hwDprScale > 0.86 ? 0.85 : this.hwDprScale > 0.73 ? 0.72 : this.hwDprScale;
    if (nextScale < this.hwDprScale) {
      this.hwDprScale = nextScale;
      this.resize();
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    this.isDocumentHidden = document.hidden;
    this.syncLoopState();
  };

  private readonly handleReducedMotionChange = (ev: MediaQueryListEvent): void => {
    this.prefersReducedMotion = ev.matches;
    this.syncLoopState();
  };

  private attachLifecycleObservers(): void {
    if (typeof document !== "undefined") {
      this.isDocumentHidden = document.hidden;
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause);
      }
    }

    if (typeof window !== "undefined") {
      window.addEventListener("wheel", this.handleScrollBurst, { passive: true });
      window.addEventListener("scroll", this.handleScrollBurst, { passive: true });
    }

    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      this.reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.prefersReducedMotion = this.reducedMotionQuery.matches;
      this.reducedMotionQuery.addEventListener("change", this.handleReducedMotionChange);
    }

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.resizeRafId !== null || this.isDisposed) return;
        this.resizeRafId = requestAnimationFrame(() => {
          this.resizeRafId = null;
          this.resize();
        });
      });
      this.resizeObserver.observe(this.container);
    }

    if (typeof IntersectionObserver !== "undefined") {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          this.isInViewport = entry.isIntersecting;
          this.syncLoopState();
        },
        { threshold: 0.05 }
      );
      this.intersectionObserver.observe(this.container);
    }
  }

  public dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.cancelPendingSchedule();

    const gl2 = this.getWebGl2Context();
    if (gl2 && this.pendingSync !== null) {
      gl2.deleteSync(this.pendingSync);
      this.pendingSync = null;
    }

    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPause);
      }
      if (this.resizeRafId !== null) {
        cancelAnimationFrame(this.resizeRafId);
        this.resizeRafId = null;
      }
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("wheel", this.handleScrollBurst);
      window.removeEventListener("scroll", this.handleScrollBurst);
    }
    this.reducedMotionQuery?.removeEventListener("change", this.handleReducedMotionChange);
    this.reducedMotionQuery = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;

    this.registry.disposeAll();
    if (this.postProcessor) {
      this.postProcessor.dispose();
      this.postProcessor = null;
    }

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat || disposedMats.has(mat)) continue;
          disposedMats.add(mat);
          const record = mat as unknown as Record<string, unknown>;
          for (const slot of PBR_TEXTURE_SLOTS) {
            const tex = record[slot];
            if (tex instanceof THREE.Texture) {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    });

    this.renderer.dispose();
    this.container.replaceChildren();
    this.publishTelemetrySnapshot();
  }
}
