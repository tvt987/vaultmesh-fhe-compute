import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  advanceFheActivityState,
  createInitialFheActivityState,
  FHE_ACTIVITY_PHASES,
  getFheActivityPhase,
  getNextFheActivityPhaseId,
  sampleFheChoreography,
  selectFheActivityPhase,
  toggleFheAutoCycle
} from "../fheActivityDirector";

const SRC_ROOT = join(resolve(process.cwd()), "src");

describe("Wave 18 FHE Living World Activity Director & Choreography Engine", () => {
  it("defines 4 ordered bilingual FHE choreography phases with zero emoji codepoints", () => {
    expect(FHE_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      "blind-encrypt",
      "homomorphic-op",
      "bootstrap-scrub",
      "zero-exposure"
    ]);

    const emojiPattern = /\p{Extended_Pictographic}/u;
    for (const phase of FHE_ACTIVITY_PHASES) {
      expect(phase.durationSec).toBeGreaterThan(2);
      for (const locale of ["en", "vi"] as const) {
        const copy = phase.labels[locale];
        expect(copy.title.length).toBeGreaterThan(3);
        expect(copy.detail.length).toBeGreaterThan(10);
        expect(copy.badge.length).toBeGreaterThan(2);
        expect(emojiPattern.test(copy.title)).toBe(false);
        expect(emojiPattern.test(copy.detail)).toBe(false);
        expect(emojiPattern.test(copy.badge)).toBe(false);
      }
    }
  });

  it("handles manual phase selection, transition tracking, and auto-cycle toggle cleanly", () => {
    const init = createInitialFheActivityState();
    expect(init.phaseId).toBe("blind-encrypt");
    expect(init.autoCycle).toBe(true);
    expect(init.transitionCount).toBe(0);

    const jumped = selectFheActivityPhase(init, "bootstrap-scrub");
    expect(jumped.phaseId).toBe("bootstrap-scrub");
    expect(jumped.autoCycle).toBe(false);
    expect(jumped.phaseElapsedSec).toBe(0);
    expect(jumped.transitionCount).toBe(1);

    const keptAuto = selectFheActivityPhase(init, "homomorphic-op", { keepAutoCycle: true });
    expect(keptAuto.phaseId).toBe("homomorphic-op");
    expect(keptAuto.autoCycle).toBe(true);

    const toggledOn = toggleFheAutoCycle(jumped);
    expect(toggledOn.autoCycle).toBe(true);
    expect(toggledOn.phaseId).toBe("bootstrap-scrub");
    expect(toggleFheAutoCycle(toggledOn).autoCycle).toBe(false);
  });

  it("clamps dt <= 0.05s, ignores invalid deltas, and wraps cleanly across all 4 phases", () => {
    let state = createInitialFheActivityState("blind-encrypt", true);

    expect(advanceFheActivityState(state, 0)).toBe(state);
    expect(advanceFheActivityState(state, -1.5)).toBe(state);
    expect(advanceFheActivityState(state, Number.NaN)).toBe(state);

    // Large dt spike must clamp strictly to 0.05s
    const spiked = advanceFheActivityState(state, 10.0);
    expect(spiked.phaseElapsedSec).toBeCloseTo(0.05, 6);
    expect(spiked.phaseId).toBe("blind-encrypt");

    // Step through an entire 4-phase loop in 0.05s increments
    const seen: string[] = [state.phaseId];
    for (let i = 0; i < 650; i++) {
      state = advanceFheActivityState(state, 0.05);
      if (seen[seen.length - 1] !== state.phaseId) {
        seen.push(state.phaseId);
      }
      if (state.cycleCount >= 1) break;
    }

    expect(seen).toEqual([
      "blind-encrypt",
      "homomorphic-op",
      "bootstrap-scrub",
      "zero-exposure",
      "blind-encrypt"
    ]);
    expect(state.cycleCount).toBe(1);
    expect(state.transitionCount).toBe(4);
  });

  it("does not auto-advance phases when autoCycle is disabled", () => {
    let locked = selectFheActivityPhase(createInitialFheActivityState(), "bootstrap-scrub");
    expect(locked.autoCycle).toBe(false);

    for (let i = 0; i < 400; i++) {
      locked = advanceFheActivityState(locked, 0.05);
    }
    expect(locked.phaseId).toBe("bootstrap-scrub");
    expect(locked.phaseElapsedSec).toBeGreaterThan(15);
    expect(locked.cycleCount).toBe(0);
  });

  it("produces distinct deterministic choreography outputs for all 4 FHE phases", () => {
    const s1 = sampleFheChoreography(createInitialFheActivityState("blind-encrypt", true), 2.0);
    const s2 = sampleFheChoreography(createInitialFheActivityState("homomorphic-op", false), 2.0);
    const s3 = sampleFheChoreography(createInitialFheActivityState("bootstrap-scrub", false), 2.0);
    const s4 = sampleFheChoreography(createInitialFheActivityState("zero-exposure", false), 2.0);

    expect(s1.turretMode).toBe("encrypt-dispatch");
    expect(s1.orbLaunchIntensity).toBe(1.0);
    expect(s1.scrubLaserActive).toBe(false);
    expect(s1.shuttleProgress).toBeGreaterThanOrEqual(0);
    expect(s1.shuttleProgress).toBeLessThanOrEqual(1);

    expect(s2.turretMode).toBe("track-homomorphic");
    expect(s2.fusionRingIntensity).toBe(1.0);
    expect(s2.noiseRingLevel).toBeGreaterThan(0.5);
    expect(s2.scrubberOrbitSpeed).toBeGreaterThan(s1.scrubberOrbitSpeed);

    expect(s3.turretMode).toBe("laser-bootstrap");
    expect(s3.scrubLaserActive).toBe(true);
    expect(s3.scrubLaserIntensity).toBeGreaterThan(0.7);
    expect(s3.laserBeamIntensity).toBeGreaterThan(0.9);
    expect(s3.containmentRingPulse).toBe(1.0);
    expect(s3.scrubLaserYNorm).toBeGreaterThanOrEqual(0);
    expect(s3.scrubLaserYNorm).toBeLessThanOrEqual(1);

    expect(s4.turretMode).toBe("seal-verify");
    expect(s4.zeroExposureCrownIntensity).toBe(1.0);
    expect(s4.orbReturnIntensity).toBe(1.0);
    expect(s4.clarityRatio).toBe(1.0);

    expect(getNextFheActivityPhaseId("zero-exposure")).toBe("blind-encrypt");
    expect(getFheActivityPhase("bootstrap-scrub").recommendedGate).toBe("BOOTSTRAP");
  });

  it("enforces Wave 21C non-human robotics, zero PointLights, and zero emojis inside livingFheActors.ts", () => {
    const actorsSrc = readFileSync(join(SRC_ROOT, "graphics", "livingFheActors.ts"), "utf8");
    expect(actorsSrc).not.toContain("PointLight");
    expect(/\p{Extended_Pictographic}/u.test(actorsSrc)).toBe(false);
    // Zero cartoon human anatomy or human engineer identifiers
    expect(actorsSrc).not.toContain("engineerGroup");
    expect(actorsSrc).not.toContain("privacy-engineer");
    expect(actorsSrc).not.toContain("hairCap");
    expect(actorsSrc).not.toContain("scleraMat");
    // Context-authentic FHE robotics present
    expect(actorsSrc).toContain("cryo-laser-alpha");
    expect(actorsSrc).toContain("cryo-laser-beta");
    expect(actorsSrc).toContain("scrubber-satellite");
    expect(actorsSrc).toContain("ciphertext-shuttle");
  });
});
