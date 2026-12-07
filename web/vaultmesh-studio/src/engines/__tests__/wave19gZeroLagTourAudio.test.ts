import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  detectRenderTier,
  createLazyBloomPipeline,
  shouldEnableLazyBloom
} from "../../graphics";
import {
  FheAudioFoleyEngine,
  type AudioBufferLike,
  type AudioBufferSourceNodeLike,
  type AudioContextLike,
  type AudioParamLike,
  type BiquadFilterNodeLike,
  type GainNodeLike,
  type OscillatorNodeLike
} from "../fheAudioFoley";
import {
  advanceFheTourState,
  cancelFheGuidedTour,
  createInitialFheTourState,
  FHE_GUIDED_TOUR_STOPS,
  getFheTourStop,
  jumpFheTourStop,
  sampleFheTourCamera,
  shortestAngleDelta,
  smootherstepC2,
  startFheGuidedTour
} from "../fheGuidedTour";

const STUDIO_ROOT = resolve(process.cwd());
const SRC_ROOT = join(STUDIO_ROOT, "src");

function createMockAudioContext() {
  let state: AudioContextState = "running";
  let oscCount = 0;
  let suspendCalls = 0;
  let resumeCalls = 0;
  let closeCalls = 0;
  const filterFreqHistory: number[] = [];

  const makeParam = (initial = 0, trackFilter = false): AudioParamLike => {
    const param: AudioParamLike = {
      value: initial,
      setValueAtTime(v: number) {
        param.value = v;
        if (trackFilter) filterFreqHistory.push(v);
        return param;
      },
      linearRampToValueAtTime(v: number) {
        param.value = v;
        if (trackFilter) filterFreqHistory.push(v);
        return param;
      },
      exponentialRampToValueAtTime(v: number) {
        param.value = v;
        if (trackFilter) filterFreqHistory.push(v);
        return param;
      },
      setTargetAtTime(v: number) {
        param.value = v;
        if (trackFilter) filterFreqHistory.push(v);
        return param;
      }
    };
    return param;
  };

  const ctx: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 1.0,
    sampleRate: 44100,
    destination: {
      connect() {},
      disconnect() {}
    },
    createGain(): GainNodeLike {
      return {
        gain: makeParam(1),
        connect() {},
        disconnect() {}
      };
    },
    createOscillator(): OscillatorNodeLike {
      oscCount += 1;
      const osc: OscillatorNodeLike = {
        type: "sine",
        frequency: makeParam(440),
        detune: makeParam(0),
        onended: null,
        connect() {},
        disconnect() {},
        start() {},
        stop() {
          osc.onended?.();
        }
      };
      return osc;
    },
    createBiquadFilter(): BiquadFilterNodeLike {
      return {
        type: "lowpass",
        frequency: makeParam(400, true),
        Q: makeParam(1),
        connect() {},
        disconnect() {}
      };
    },
    createBuffer(_channels: number, length: number): AudioBufferLike {
      const data = new Float32Array(length);
      return {
        getChannelData() {
          return data;
        }
      };
    },
    createBufferSource(): AudioBufferSourceNodeLike {
      return {
        buffer: null,
        loop: false,
        connect() {},
        disconnect() {},
        start() {},
        stop() {}
      };
    },
    resume() {
      state = "running";
      resumeCalls += 1;
    },
    suspend() {
      state = "suspended";
      suspendCalls += 1;
    },
    close() {
      state = "closed";
      closeCalls += 1;
    }
  };

  return {
    ctx,
    getStats: () => ({
      state,
      oscCount,
      suspendCalls,
      resumeCalls,
      closeCalls,
      filterFreqHistory: [...filterFreqHistory]
    })
  };
}

describe("Wave 19G — Zero-Lag Bundle Hygiene, Shadow Clamping, Lazy Bloom, Guided Tour & Audio Foley", () => {
  it("enforces modulePreload.resolveDependencies exclusion and preload-helper placement in vite.config.ts", () => {
    const viteCfg = readFileSync(join(STUDIO_ROOT, "vite.config.ts"), "utf8");
    expect(viteCfg).toContain("modulePreload");
    expect(viteCfg).toContain("resolveDependencies");
    expect(viteCfg).toContain("ProjectDocsDrawer");
    expect(viteCfg).toContain("workbench-deep");
    expect(viteCfg).toContain("three-postprocessing");
    expect(viteCfg).toContain("vite/preload-helper");
  });

  it("clamps shadow maps <= 1024 on discrete GPU and 512 BasicShadowMap on SwiftShader, bypassing bloom on SwiftShader/iGPU", async () => {
    const swProfile = detectRenderTier(null);
    expect(swProfile.tier).toBe("balanced-swiftshader");
    expect(swProfile.shadowMapSize).toBe(512);
    expect(swProfile.shadowMapType).toBe(THREE.BasicShadowMap);
    expect(shouldEnableLazyBloom(swProfile)).toBe(false);

    const mockDiscreteGl = {
      RENDERER: 0x1f01,
      VENDOR: 0x1f00,
      getExtension: (name: string) =>
        name === "WEBGL_debug_renderer_info"
          ? { UNMASKED_RENDERER_WEBGL: 0x9246, UNMASKED_VENDOR_WEBGL: 0x9245 }
          : null,
      getParameter: (param: number) =>
        param === 0x9246 ? "ANGLE (NVIDIA GeForce RTX 4070 Direct3D11)" : "NVIDIA"
    } as unknown as WebGL2RenderingContext;

    const discreteProfile = detectRenderTier(mockDiscreteGl);
    expect(discreteProfile.tier).toBe("high-gpu");
    expect(discreteProfile.shadowMapSize).toBeLessThanOrEqual(1024);
    expect(discreteProfile.shadowMapSize).toBe(1024);
    expect(discreteProfile.shadowMapType).toBe(THREE.PCFSoftShadowMap);
    expect(shouldEnableLazyBloom(discreteProfile)).toBe(true);

    const mockIntegratedGl = {
      ...mockDiscreteGl,
      getParameter: (param: number) =>
        param === 0x9246 ? "ANGLE (Intel(R) Iris(R) Xe Graphics Direct3D11)" : "Intel"
    } as unknown as WebGL2RenderingContext;

    const igpuProfile = detectRenderTier(mockIntegratedGl);
    expect(igpuProfile.tier).toBe("high-gpu");
    expect(shouldEnableLazyBloom(igpuProfile)).toBe(false);

    // Lazy bloom pipeline returns null immediately on SwiftShader & iGPU
    const bypassed = await createLazyBloomPipeline(
      {} as THREE.WebGLRenderer,
      {} as THREE.Scene,
      {} as THREE.PerspectiveCamera,
      swProfile,
      960,
      620
    );
    expect(bypassed).toBeNull();

    // Zero static postprocessing imports inside runtime/scene/component
    for (const rel of [
      "graphics/studioStageRuntime.ts",
      "graphics/fheReactorScene.ts",
      "components/NoiseTower3D.tsx"
    ]) {
      const src = readFileSync(join(SRC_ROOT, rel), "utf8");
      expect(src).not.toMatch(/import\s+.*(EffectComposer|UnrealBloomPass|OutputPass)/);
    }
  });

  it("wraps non-urgent React FHE computations and presets in useDeferredValue and startTransition", () => {
    for (const rel of [
      "App.tsx",
      "tabs/BlindInferenceTab.tsx",
      "tabs/SchemeBenchTab.tsx",
      "tabs/SecurityExportTab.tsx"
    ]) {
      const src = readFileSync(join(SRC_ROOT, rel), "utf8");
      expect(src, `${rel} should use useDeferredValue`).toContain("useDeferredValue");
      expect(src, `${rel} should use startTransition`).toContain("startTransition");
    }

    // App.tsx should NOT eagerly preload ProjectDocsDrawer on T+320ms
    const appSrc = readFileSync(join(SRC_ROOT, "App.tsx"), "utf8");
    const timerBlock = appSrc.slice(appSrc.indexOf("mountDeferred"), appSrc.indexOf("resolveStudioShortcut"));
    expect(timerBlock).not.toContain("loadProjectDocsDrawer");
  });

  it("computes C2 smoothstep spherical camera glides across all 4 bilingual FHE tour stops without clipping core", () => {
    expect(FHE_GUIDED_TOUR_STOPS).toHaveLength(4);
    expect(FHE_GUIDED_TOUR_STOPS[0].id).toBe("cryo-laser-console");
    const emojiPattern = /\p{Extended_Pictographic}/u;
    for (const stop of FHE_GUIDED_TOUR_STOPS) {
      expect(emojiPattern.test(stop.labels.en.title)).toBe(false);
      expect(emojiPattern.test(stop.labels.vi.title)).toBe(false);
      expect(stop.labels.en.title).not.toMatch(/architect|engineer/i);
      expect(stop.labels.vi.title).not.toMatch(/kỹ sư/i);
      expect(stop.glideDurationSec).toBeGreaterThan(0.5);
      expect(stop.dwellDurationSec).toBeGreaterThan(2.0);
    }

    // C2 smoothstep properties
    expect(smootherstepC2(-0.5)).toBe(0);
    expect(smootherstepC2(0)).toBe(0);
    expect(smootherstepC2(0.5)).toBeCloseTo(0.5, 6);
    expect(smootherstepC2(1)).toBe(1);
    expect(smootherstepC2(1.5)).toBe(1);
    expect(smootherstepC2(0.25)).toBeLessThan(0.25);
    expect(smootherstepC2(0.75)).toBeGreaterThan(0.75);

    // Shortest angle wrapping across +/- PI
    expect(shortestAngleDelta(3.0, -3.0)).toBeCloseTo(Math.PI * 2 - 6.0, 5);
    expect(shortestAngleDelta(-3.0, 3.0)).toBeCloseTo(-(Math.PI * 2 - 6.0), 5);

    // Full 4-stop spherical glide cycle & reactor clearance check
    const init = createInitialFheTourState();
    expect(init.active).toBe(false);

    let tour = startFheGuidedTour([0.35, 2.55, 11.15], [-0.82, 0.24, 0.05], 0);
    expect(tour.active).toBe(true);
    expect(tour.phase).toBe("gliding");
    expect(tour.stopIndex).toBe(0);

    // Large dt spike strictly clamps to 0.05s
    const spiked = advanceFheTourState(tour, 9.0);
    expect(spiked.phaseElapsedSec).toBeCloseTo(0.05, 6);

    const outPos = { x: 0, y: 0, z: 0 };
    const outLook = { x: 0, y: 0, z: 0 };
    const visitedStops: number[] = [tour.stopIndex];

    for (let i = 0; i < 650; i++) {
      tour = advanceFheTourState(tour, 0.05);
      sampleFheTourCamera(tour, i * 0.05, outPos, outLook);
      expect(Number.isFinite(outPos.x)).toBe(true);
      expect(Number.isFinite(outPos.y)).toBe(true);
      expect(Number.isFinite(outPos.z)).toBe(true);
      // Must never clip inside central quartz cylinder radius 1.28
      const distFromCore = Math.hypot(outPos.x, outPos.z);
      expect(distFromCore).toBeGreaterThan(2.5);
      if (visitedStops[visitedStops.length - 1] !== tour.stopIndex) {
        visitedStops.push(tour.stopIndex);
      }
      if (visitedStops.length >= 5) break;
    }

    expect(visitedStops).toEqual([0, 1, 2, 3, 0]);

    // Jump & graceful cancel on manual override
    const jumped = jumpFheTourStop(tour, [outPos.x, outPos.y, outPos.z], [outLook.x, outLook.y, outLook.z], 2);
    expect(jumped.stopIndex).toBe(2);
    expect(getFheTourStop(jumped.stopIndex).id).toBe("bootstrap-tower");

    const cancelled = cancelFheGuidedTour(jumped);
    expect(cancelled.active).toBe(false);
    expect(advanceFheTourState(cancelled, 0.05)).toBe(cancelled);
  });

  it("keeps Web Audio foley muted with ZERO AudioContext until opt-in, auto-silences cleanly, and falls back safely", () => {
    let factoryCalls = 0;
    const mock = createMockAudioContext();

    const foley = new FheAudioFoleyEngine({
      attachGlobalListeners: false,
      createAudioContext: () => {
        factoryCalls += 1;
        return mock.ctx;
      }
    });

    // Default muted: ZERO AudioContext even when telemetry/chimes fire
    foley.updateTelemetry({ noiseRatio: 0.72, circuitDepth: 18, overflowed: false });
    foley.triggerBootstrapChime();
    foley.notifyPhaseTransition("bootstrap-scrub");
    expect(factoryCalls).toBe(0);
    expect(foley.getSnapshot().enabled).toBe(false);
    expect(foley.getSnapshot().contextCreated).toBe(false);
    expect(foley.getSnapshot().silenced).toBe(true);

    // User opts in -> lazily constructs procedural audio graph
    expect(foley.toggle()).toBe(true);
    expect(factoryCalls).toBe(1);
    expect(foley.getSnapshot().enabled).toBe(true);
    expect(foley.getSnapshot().contextCreated).toBe(true);
    expect(foley.getSnapshot().silenced).toBe(false);

    // Telemetry updates modulate noise-budget hiss cutoff upward with depth/noise
    const beforeFreqs = mock.getStats().filterFreqHistory.length;
    foley.updateTelemetry({ noiseRatio: 0.15, circuitDepth: 2, overflowed: false });
    const lowFreq = mock.getStats().filterFreqHistory.at(-1) ?? 0;
    foley.updateTelemetry({ noiseRatio: 0.88, circuitDepth: 22, overflowed: true });
    const highFreq = mock.getStats().filterFreqHistory.at(-1) ?? 0;
    expect(mock.getStats().filterFreqHistory.length).toBeGreaterThan(beforeFreqs);
    expect(highFreq).toBeGreaterThan(lowFreq);

    // Bootstrap harmonic chime synthesizes oscillators cleanly
    const oscBeforeChime = mock.getStats().oscCount;
    foley.triggerBootstrapChime();
    expect(mock.getStats().oscCount).toBeGreaterThan(oscBeforeChime);
    expect(foley.getSnapshot().chimeCount).toBe(1);

    // External pause (docs drawer open / paused) silences & suspends immediately
    foley.setExternalPaused(true);
    expect(foley.getSnapshot().silenced).toBe(true);
    expect(mock.getStats().suspendCalls).toBeGreaterThanOrEqual(1);

    foley.setExternalPaused(false);
    expect(foley.getSnapshot().silenced).toBe(false);
    expect(mock.getStats().resumeCalls).toBeGreaterThanOrEqual(1);

    // Dispose closes context and ignores subsequent calls
    foley.dispose();
    expect(foley.getSnapshot().disposed).toBe(true);
    expect(mock.getStats().closeCalls).toBe(1);
    expect(foley.setEnabled(true)).toBe(false);

    // Safe no-op fallback when AudioContext is absent
    const fallbackFoley = new FheAudioFoleyEngine({
      attachGlobalListeners: false,
      createAudioContext: () => null
    });
    expect(fallbackFoley.setEnabled(true)).toBe(false);
    expect(fallbackFoley.getSnapshot().supported).toBe(false);
    expect(fallbackFoley.getSnapshot().contextCreated).toBe(false);
    fallbackFoley.triggerBootstrapChime();
    fallbackFoley.dispose();

    // Zero external audio URLs or CDN links inside fheAudioFoley.ts
    const foleySrc = readFileSync(join(SRC_ROOT, "engines", "fheAudioFoley.ts"), "utf8");
    expect(foleySrc).not.toMatch(/https?:\/\/|\.(mp3|wav|ogg|m4a)/i);
    expect(foleySrc).toContain("tvt:pause-bg-webgl");
    expect(foleySrc).toContain("visibilitychange");
  });
});
