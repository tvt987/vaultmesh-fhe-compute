import * as THREE from "three";
import type { RenderTierProfile } from "./studioStageRuntime";

const INTEGRATED_GPU_PATTERN =
  /intel|uhd|iris|radeon\s+graphics|radeon\(tm\)\s+vega|vega\s+\d|mali|adreno|powervr/i;

export interface LazyBloomPipeline {
  render(): void;
  setSize(width: number, height: number): void;
  dispose(): void;
}

export function isIntegratedGpuRenderer(rendererString: string): boolean {
  return INTEGRATED_GPU_PATTERN.test(rendererString || "");
}

/**
 * Wave 19G Zero-Lag Gate:
 * Strictly bypasses EffectComposer / UnrealBloomPass / OutputPass on SwiftShader
 * and integrated/mobile GPUs so zero postprocessing chunk or render targets are allocated.
 */
export function shouldEnableLazyBloom(profile: RenderTierProfile): boolean {
  if (profile.tier !== "high-gpu") return false;
  if (isIntegratedGpuRenderer(profile.rendererString)) return false;
  return true;
}

/**
 * Lazily imports Three.js postprocessing passes ONLY on discrete high-GPU tiers.
 * Returns null immediately on balanced-swiftshader or integrated GPUs.
 */
export async function createLazyBloomPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  profile: RenderTierProfile,
  width: number,
  height: number
): Promise<LazyBloomPipeline | null> {
  if (!shouldEnableLazyBloom(profile)) {
    return null;
  }

  try {
    const [composerMod, renderPassMod, bloomPassMod, outputPassMod] = await Promise.all([
      import("three/examples/jsm/postprocessing/EffectComposer.js"),
      import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
      import("three/examples/jsm/postprocessing/OutputPass.js")
    ]);

    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    const composer = new composerMod.EffectComposer(renderer);
    composer.setSize(safeW, safeH);

    const renderPass = new renderPassMod.RenderPass(scene, camera);
    const bloomPass = new bloomPassMod.UnrealBloomPass(
      new THREE.Vector2(safeW, safeH),
      0.22,
      0.35,
      0.92
    );
    const outputPass = new outputPassMod.OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    let isDisposed = false;

    return {
      render() {
        if (!isDisposed) {
          composer.render();
        }
      },
      setSize(nextW: number, nextH: number) {
        if (isDisposed) return;
        const w = Math.max(1, Math.floor(nextW));
        const h = Math.max(1, Math.floor(nextH));
        composer.setSize(w, h);
        bloomPass.setSize(w, h);
      },
      dispose() {
        if (isDisposed) return;
        isDisposed = true;
        bloomPass.dispose();
        outputPass.dispose();
        composer.dispose();
      }
    };
  } catch {
    return null;
  }
}
