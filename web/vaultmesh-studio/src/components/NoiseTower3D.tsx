import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { CameraPreset, FheScheme, RingDegree } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";
import {
  clampFrameDelta,
  createFpsWindow,
  recordFpsFrame,
  shouldRunRenderLoop
} from "../utils/studioMotion";

interface NoiseTower3DProps {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  noisePercent: number;
  remainingBudgetBits: number;
  effectiveLog2Q: number;
  overflowed: boolean;
  bootstrapPulse: number;
  cameraPreset: CameraPreset;
  onCameraChange: (preset: CameraPreset) => void;
  paused?: boolean;
  onTogglePause?: () => void;
  resetSignal?: number;
  onResetCamera?: () => void;
  t: TranslationPack;
}

const CAMERA_TARGETS: Record<CameraPreset, { pos: [number, number, number]; look: [number, number, number] }> = {
  TOWER: { pos: [0.2, 2.3, 8.6], look: [0, 0.35, 0] },
  CIRCUIT: { pos: [6.8, 3.6, 5.8], look: [0, 0.1, 0] },
  TOP: { pos: [0.01, 9.6, 1.8], look: [0, 0, 0] }
};

function getNoiseHex(noisePercent: number, overflowed: boolean): number {
  if (overflowed || noisePercent >= 84) return 0xf43f5e;
  if (noisePercent >= 56) return 0xa855f7;
  return 0x10b981;
}

export default function NoiseTower3D({
  scheme,
  ringDegreeN,
  noisePercent,
  remainingBudgetBits,
  effectiveLog2Q,
  overflowed,
  bootstrapPulse,
  cameraPreset,
  onCameraChange,
  paused = false,
  onTogglePause,
  resetSignal = 0,
  onResetCamera,
  t
}: NoiseTower3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    noisePercent,
    overflowed,
    cameraPreset,
    ringDegreeN,
    scheme,
    bootstrapWaveProgress: 1.5
  });

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const labelsRef = useRef({ paused: t.hudPausedGpu, reduced: t.hudReducedGpu });
  labelsRef.current = { paused: t.hudPausedGpu, reduced: t.hudReducedGpu };

  const syncLoopRef = useRef<(() => void) | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const resetOrbitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current.noisePercent = noisePercent;
    stateRef.current.overflowed = overflowed;
    stateRef.current.cameraPreset = cameraPreset;
    stateRef.current.ringDegreeN = ringDegreeN;
    stateRef.current.scheme = scheme;
    renderOnceRef.current?.();
  }, [noisePercent, overflowed, cameraPreset, ringDegreeN, scheme]);

  useEffect(() => {
    if (bootstrapPulse > 0) {
      stateRef.current.bootstrapWaveProgress = 0;
      renderOnceRef.current?.();
    }
  }, [bootstrapPulse]);

  useEffect(() => {
    if (resetSignal > 0) {
      resetOrbitRef.current?.();
    }
  }, [resetSignal]);

  useEffect(() => {
    syncLoopRef.current?.();
  }, [paused, t.hudPausedGpu, t.hudReducedGpu]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 260);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0f19, 0.042);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(...CAMERA_TARGETS.TOWER.pos);
    camera.lookAt(...CAMERA_TARGETS.TOWER.look);

    // Lighting
    const ambient = new THREE.AmbientLight(0xcbd5e1, 0.85);
    scene.add(ambient);

    const keyLight = new THREE.PointLight(0xa855f7, 3.2, 26);
    keyLight.position.set(5, 6, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x22d3ee, 2.8, 24);
    rimLight.position.set(-5, 3, -4);
    scene.add(rimLight);

    const bottomLight = new THREE.PointLight(0x10b981, 2.0, 14);
    bottomLight.position.set(0, -3.2, 2);
    scene.add(bottomLight);

    // Subtle Cryptographic Ground Grid
    const grid = new THREE.GridHelper(16, 24, 0x243454, 0x162036);
    grid.position.y = -2.2;
    scene.add(grid);

    const towerHeight = 4.2;
    const towerBaseY = -2.0;

    // Outer Transparent Modulus Cylinder (log2 Q)
    const outerGeo = new THREE.CylinderGeometry(1.18, 1.18, towerHeight, 48, 1, true);
    const outerMat = new THREE.MeshPhongMaterial({
      color: 0x22d3ee,
      emissive: 0x0e2a40,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      shininess: 90,
      depthWrite: false
    });
    const outerCylinder = new THREE.Mesh(outerGeo, outerMat);
    outerCylinder.position.y = towerBaseY + towerHeight / 2;
    scene.add(outerCylinder);

    // Cylinder Wireframe Ribs
    const ribMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 });
    const qHalfRibMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.88 });
    const levelFractions = [0.0, 0.25, 0.5, 0.75, 1.0];
    levelFractions.forEach((frac, idx) => {
      const ringGeo = new THREE.TorusGeometry(1.2, idx === 4 ? 0.04 : 0.018, 12, 64);
      const ring = new THREE.Mesh(ringGeo, idx === 4 ? qHalfRibMat : ribMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = towerBaseY + frac * towerHeight;
      scene.add(ring);
    });

    // Base Pedestal
    const baseGeo = new THREE.CylinderGeometry(1.48, 1.62, 0.26, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x131a2a,
      metalness: 0.6,
      roughness: 0.35
    });
    const pedestal = new THREE.Mesh(baseGeo, baseMat);
    pedestal.position.y = towerBaseY - 0.14;
    scene.add(pedestal);

    // Rising Luminous Noise-Level Core
    const coreGeo = new THREE.CylinderGeometry(0.92, 0.92, 1.0, 40);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.68,
      metalness: 0.25,
      roughness: 0.2,
      transparent: true,
      opacity: 0.86
    });
    const noiseCore = new THREE.Mesh(coreGeo, coreMat);
    noiseCore.position.y = towerBaseY + 0.5;
    scene.add(noiseCore);

    // Top Noise Cap Disc
    const capGeo = new THREE.CircleGeometry(0.93, 40);
    const capMat = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    const noiseCap = new THREE.Mesh(capGeo, capMat);
    noiseCap.rotation.x = -Math.PI / 2;
    scene.add(noiseCap);

    // Bootstrapping Refresh Wave Ring (sweeps downward on trigger)
    const waveGeo = new THREE.TorusGeometry(1.45, 0.08, 16, 64);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0
    });
    const bootstrapWave = new THREE.Mesh(waveGeo, waveMat);
    bootstrapWave.rotation.x = Math.PI / 2;
    scene.add(bootstrapWave);

    // Glowing Cyclotomic Polynomial Lattice Rings
    const latticeGroup = new THREE.Group();
    latticeGroup.position.y = 0.15;
    scene.add(latticeGroup);

    const ringSpecs = [
      { radius: 2.05, tiltX: 0.42, tiltZ: 0.18, color: 0xa855f7, nodes: 16 },
      { radius: 2.55, tiltX: -0.35, tiltZ: 0.48, color: 0x22d3ee, nodes: 20 },
      { radius: 1.72, tiltX: 0.18, tiltZ: -0.55, color: 0x10b981, nodes: 12 }
    ];

    const latticeSubGroups: THREE.Group[] = [];
    const nodeGeo = new THREE.SphereGeometry(0.055, 12, 12);

    ringSpecs.forEach((spec) => {
      const sub = new THREE.Group();
      sub.rotation.set(spec.tiltX, 0, spec.tiltZ);

      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius, 0.016, 10, 80),
        new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.55 })
      );
      torus.rotation.x = Math.PI / 2;
      sub.add(torus);

      const nodeMat = new THREE.MeshBasicMaterial({ color: spec.color });
      for (let i = 0; i < spec.nodes; i++) {
        const angle = (i / spec.nodes) * Math.PI * 2;
        const sphere = new THREE.Mesh(nodeGeo, nodeMat);
        sphere.position.set(Math.cos(angle) * spec.radius, 0, Math.sin(angle) * spec.radius);
        sub.add(sphere);
      }

      latticeGroup.add(sub);
      latticeSubGroups.push(sub);
    });

    // Orbital Homomorphic Circuit Graph (7 Gate Nodes + Connecting Conduits + Animated Packets)
    const circuitGroup = new THREE.Group();
    scene.add(circuitGroup);

    const gateColors = [0x22d3ee, 0x10b981, 0xa855f7, 0xc084fc, 0x38bdf8, 0x10b981, 0xf59e0b];
    const gateRadius = 3.6;
    const gatePositions: THREE.Vector3[] = [];
    const gateMeshes: THREE.Mesh[] = [];

    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 - Math.PI / 2;
      const y = -1.25 + (i / 6) * 2.55;
      const pos = new THREE.Vector3(Math.cos(angle) * gateRadius, y, Math.sin(angle) * gateRadius);
      gatePositions.push(pos);

      const geo = i === 5 ? new THREE.OctahedronGeometry(0.24, 0) : new THREE.BoxGeometry(0.32, 0.32, 0.32);
      const mat = new THREE.MeshStandardMaterial({
        color: gateColors[i],
        emissive: gateColors[i],
        emissiveIntensity: 0.55,
        metalness: 0.4,
        roughness: 0.25
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      circuitGroup.add(mesh);
      gateMeshes.push(mesh);

      // Spoke beam connecting circuit node to modulus tower
      const spokePts = [pos, new THREE.Vector3(pos.x * 0.34, pos.y, pos.z * 0.34)];
      const spokeGeo = new THREE.BufferGeometry().setFromPoints(spokePts);
      const spokeLine = new THREE.Line(
        spokeGeo,
        new THREE.LineBasicMaterial({ color: gateColors[i], transparent: true, opacity: 0.28 })
      );
      circuitGroup.add(spokeLine);
    }

    const circuitCurve = new THREE.CatmullRomCurve3(gatePositions, true);
    const conduitGeo = new THREE.TubeGeometry(circuitCurve, 120, 0.026, 8, true);
    const conduitMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.45
    });
    circuitGroup.add(new THREE.Mesh(conduitGeo, conduitMat));

    // Animated ciphertext photon packets flowing along the circuit
    const packetGeo = new THREE.SphereGeometry(0.085, 12, 12);
    const packetMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const packets: THREE.Mesh[] = [];
    for (let p = 0; p < 5; p++) {
      const m = new THREE.Mesh(packetGeo, packetMat);
      circuitGroup.add(m);
      packets.push(m);
    }

    let currentVisualNoise = Math.max(0.08, Math.min(1.0, stateRef.current.noisePercent / 100));
    const currentCamPos = new THREE.Vector3(...CAMERA_TARGETS.TOWER.pos);
    const currentLookAt = new THREE.Vector3(...CAMERA_TARGETS.TOWER.look);
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const scratchPacketPt = new THREE.Vector3();
    const targetColor = new THREE.Color(0x10b981);
    const liveColor = new THREE.Color(0x10b981);

    // Smooth interactive pointer drag orbit & wheel zoom
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let yawOffset = 0;
    let pitchOffset = 0;
    let zoomScale = 1.0;

    const onPointerDown = (ev: PointerEvent) => {
      dragging = true;
      lastX = ev.clientX;
      lastY = ev.clientY;
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (!dragging) return;
      yawOffset += (ev.clientX - lastX) * 0.008;
      pitchOffset = Math.max(-2.2, Math.min(2.8, pitchOffset + (ev.clientY - lastY) * 0.015));
      lastX = ev.clientX;
      lastY = ev.clientY;
      if (rafId === null) renderFrame(0, false);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      zoomScale = Math.max(0.68, Math.min(1.5, zoomScale + ev.deltaY * 0.0008));
      if (rafId === null) renderFrame(0, false);
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = "grab";
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    domEl.addEventListener("wheel", onWheel, { passive: false });

    // Wave 9: 60Hz/120Hz rAF lifecycle with visibilitychange + IntersectionObserver + reduced-motion
    const reducedMotionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let prefersReducedMotion = reducedMotionQuery?.matches ?? false;
    let isDocHidden = typeof document !== "undefined" ? document.hidden : false;
    let isInViewport = true;
    let rafId: number | null = null;
    let lastFrameTs: number | null = null;
    let elapsed = 0;
    const fpsWindow = createFpsWindow(performance.now());

    const setFpsPillState = (text: string, state: "live" | "paused") => {
      const el = fpsPillRef.current;
      if (!el) return;
      el.textContent = text;
      el.dataset.state = state;
    };

    const renderFrame = (dt: number, advanceAnim: boolean) => {
      if (advanceAnim) {
        elapsed += dt;
      }
      const s = stateRef.current;

      // Smooth noise-core height & color transition (frame-rate-independent exponential damping)
      const desiredRatio = Math.max(0.06, Math.min(1.0, s.noisePercent / 100));
      currentVisualNoise += (desiredRatio - currentVisualNoise) * (advanceAnim ? 1 - Math.exp(-6.5 * dt) : 1);

      const coreH = Math.max(0.18, currentVisualNoise * (towerHeight - 0.08));
      noiseCore.scale.set(1, coreH, 1);
      noiseCore.position.y = towerBaseY + coreH / 2 + 0.02;
      noiseCap.position.y = towerBaseY + coreH + 0.03;

      targetColor.setHex(getNoiseHex(s.noisePercent, s.overflowed));
      liveColor.lerp(targetColor, advanceAnim ? 1 - Math.exp(-5.5 * dt) : 1);
      coreMat.color.copy(liveColor);
      coreMat.emissive.copy(liveColor);
      capMat.color.copy(liveColor);

      // Pulse intensity on overflow
      const pulse = s.overflowed ? 0.72 + Math.sin(elapsed * 8.0) * 0.28 : 0.62 + Math.sin(elapsed * 2.4) * 0.08;
      coreMat.emissiveIntensity = pulse;

      // Bootstrapping wave sweep from top down to bottom
      if (s.bootstrapWaveProgress < 1.2) {
        if (advanceAnim) {
          s.bootstrapWaveProgress += dt * 1.15;
        }
        const p = Math.min(1, s.bootstrapWaveProgress);
        bootstrapWave.position.y = towerBaseY + (1 - p) * towerHeight;
        const scale = 1.0 + Math.sin(p * Math.PI) * 0.35;
        bootstrapWave.scale.set(scale, scale, 1);
        waveMat.opacity = Math.sin(p * Math.PI) * 0.95;
      } else {
        waveMat.opacity = 0;
      }

      // Lattice ring rotations
      latticeSubGroups[0].rotation.y = elapsed * 0.36;
      latticeSubGroups[1].rotation.y = -elapsed * 0.28;
      latticeSubGroups[2].rotation.y = elapsed * 0.5;

      // Gate node gentle spin
      gateMeshes.forEach((gm, idx) => {
        gm.rotation.y = elapsed * (0.6 + idx * 0.08);
        gm.rotation.x = elapsed * 0.35;
      });

      // Flowing ciphertext packets along circuit (zero allocations via scratchPacketPt)
      packets.forEach((pkt, idx) => {
        const u = (elapsed * 0.14 + idx / packets.length) % 1;
        circuitCurve.getPointAt(u, scratchPacketPt);
        pkt.position.copy(scratchPacketPt);
      });

      // Smooth exponential camera transition + user drag orbit
      const presetTarget = CAMERA_TARGETS[s.cameraPreset];
      const baseR = Math.hypot(presetTarget.pos[0], presetTarget.pos[2]) * zoomScale;
      const sway = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.25) * 0.035;
      const orbitAngle = Math.atan2(presetTarget.pos[0], presetTarget.pos[2]) + yawOffset + sway;
      desiredPos.set(
        Math.sin(orbitAngle) * baseR,
        Math.max(0.8, presetTarget.pos[1] * zoomScale + pitchOffset),
        Math.cos(orbitAngle) * baseR
      );
      desiredLook.set(...presetTarget.look);
      const camAlpha = advanceAnim ? 1 - Math.exp(-4.5 * dt) : 1;
      currentCamPos.lerp(desiredPos, camAlpha);
      currentLookAt.lerp(desiredLook, camAlpha);
      camera.position.copy(currentCamPos);
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      if (
        !shouldRunRenderLoop({
          hidden: isDocHidden,
          inViewport: isInViewport,
          userPaused: pausedRef.current,
          reducedMotion: prefersReducedMotion
        })
      ) {
        rafId = null;
        lastFrameTs = null;
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      const dt = lastFrameTs === null ? 0 : Math.min(clampFrameDelta(now, lastFrameTs, 0.05), 0.05);
      lastFrameTs = now;

      renderFrame(dt, true);

      const fpsText = recordFpsFrame(fpsWindow, now, 500);
      if (fpsText) {
        setFpsPillState(fpsText, "live");
      }
    };

    const syncLoop = () => {
      const active = shouldRunRenderLoop({
        hidden: isDocHidden,
        inViewport: isInViewport,
        userPaused: pausedRef.current,
        reducedMotion: prefersReducedMotion
      });
      if (active) {
        if (rafId === null) {
          lastFrameTs = null;
          fpsWindow.frames = 0;
          fpsWindow.windowStartMs = performance.now();
          setFpsPillState(`${fpsWindow.lastFps} FPS | ${fpsWindow.lastFrameMs.toFixed(1)} ms`, "live");
          rafId = window.requestAnimationFrame(animate);
        }
      } else {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        lastFrameTs = null;
        setFpsPillState(prefersReducedMotion ? labelsRef.current.reduced : labelsRef.current.paused, "paused");
        if (!isDocHidden && isInViewport) {
          renderFrame(0, false);
        }
      }
    };

    syncLoopRef.current = syncLoop;
    renderOnceRef.current = () => {
      if (rafId === null && !isDocHidden && isInViewport) {
        renderFrame(0, false);
      }
    };
    resetOrbitRef.current = () => {
      yawOffset = 0;
      pitchOffset = 0;
      zoomScale = 1.0;
      if (rafId === null && !isDocHidden && isInViewport) {
        renderFrame(0, false);
      }
    };

    const onVisibilityChange = () => {
      isDocHidden = document.hidden;
      syncLoop();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          syncLoop();
        },
        { threshold: 0.05 }
      );
      intersectionObserver.observe(container);
    }

    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      prefersReducedMotion = ev.matches;
      syncLoop();
    };
    reducedMotionQuery?.addEventListener("change", onReducedMotionChange);

    renderFrame(0, false);
    syncLoop();

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (rafId === null) renderFrame(0, false);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      syncLoopRef.current = null;
      renderOnceRef.current = null;
      resetOrbitRef.current = null;
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener("change", onReducedMotionChange);
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      domEl.removeEventListener("wheel", onWheel);
      if (rafId !== null) window.cancelAnimationFrame(rafId);

      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          if (!disposedGeos.has(obj.geometry)) {
            disposedGeos.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        }
      });
      renderer.dispose();
      container.replaceChildren();
    };
  }, []);

  const coreColorCss = overflowed || noisePercent >= 84
    ? "#F43F5E"
    : noisePercent >= 56
      ? "#A855F7"
      : "#10B981";

  return (
    <div className="vm-stage-wrap">
      {webglFailed ? (
        <svg
          viewBox="0 0 640 360"
          className="vm-stage-canvas"
          role="img"
          aria-label={t.tower3dTitle}
        >
          <rect width="640" height="360" fill="#0B0F19" />
          <ellipse cx="320" cy="295" rx="190" ry="34" fill="none" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="1.5" />
          <ellipse cx="320" cy="185" rx="150" ry="44" fill="none" stroke="#A855F7" strokeOpacity="0.55" strokeWidth="1.5" />
          <rect x="260" y="75" width="120" height="210" rx="18" fill="#131A2A" fillOpacity="0.55" stroke="#22D3EE" strokeWidth="1.5" />
          <rect
            x="272"
            y={280 - Math.max(16, (Math.min(100, noisePercent) / 100) * 196)}
            width="96"
            height={Math.max(16, (Math.min(100, noisePercent) / 100) * 196)}
            rx="10"
            fill={coreColorCss}
            fillOpacity="0.82"
          />
          <line x1="242" y1="80" x2="398" y2="80" stroke="#F43F5E" strokeDasharray="5 4" strokeWidth="2" />
          <text x="408" y="84" fill="#F43F5E" fontSize="11" fontFamily="JetBrains Mono">
            Q/2 CEILING
          </text>
          <text x="320" y="340" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="JetBrains Mono">
            {t.fallbackNotice}
          </text>
        </svg>
      ) : (
        <div ref={containerRef} className="vm-stage-canvas" />
      )}

      <div className="vm-stage-hud-top">
        <div className="vm-stage-cameras" role="group" aria-label="Camera Presets">
          {(["TOWER", "CIRCUIT", "TOP"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onCameraChange(preset)}
              className={`vm-cam-btn ${cameraPreset === preset ? "vm-cam-btn-active" : ""}`}
            >
              {preset === "TOWER" ? t.camTower : preset === "CIRCUIT" ? t.camCircuit : t.camTop}
            </button>
          ))}
          {onTogglePause && (
            <button
              type="button"
              onClick={onTogglePause}
              aria-pressed={paused}
              className={`vm-cam-btn ${paused ? "vm-cam-btn-active" : ""}`}
              title="Space"
            >
              {paused ? t.hudPlay : t.hudPause}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onCameraChange("TOWER");
              resetOrbitRef.current?.();
              onResetCamera?.();
            }}
            className="vm-cam-btn"
            title="R"
          >
            {t.hudResetCam}
          </button>
        </div>
        <div className="vm-hud-right-pills">
          {!webglFailed && (
            <span
              ref={fpsPillRef}
              className="vm-pill stage-fps-pill"
              data-testid="stage-fps-pill"
              data-state="live"
              aria-live="off"
            >
              60 FPS | 16.7 ms
            </span>
          )}
          <span
            className={`vm-pill ${
              overflowed ? "vm-pill-crimson" : noisePercent >= 56 ? "vm-pill-amethyst" : "vm-pill-emerald"
            }`}
          >
            {scheme} · N={ringDegreeN} · {noisePercent.toFixed(1)}% Q
          </span>
        </div>
      </div>

      <div className="vm-stage-hud-bottom">
        <span className="vm-stage-telemetry">
          BUDGET: {remainingBudgetBits.toFixed(1)} / {effectiveLog2Q.toFixed(0)} bits
        </span>
        <span className="vm-stage-telemetry">
          RING: Z_Q[X] / (X^{ringDegreeN} + 1)
        </span>
      </div>
    </div>
  );
}
