import type { AluGateId, Locale } from "../engine/types";

export type FheActivityPhaseId =
  | "blind-encrypt"
  | "homomorphic-op"
  | "bootstrap-scrub"
  | "zero-exposure";

export type CryoTurretMode =
  | "encrypt-dispatch"
  | "track-homomorphic"
  | "laser-bootstrap"
  | "seal-verify";

export interface FheActivityPhaseSpec {
  readonly id: FheActivityPhaseId;
  readonly index: number;
  readonly stepCode: string;
  readonly durationSec: number;
  readonly accentHex: string;
  readonly recommendedGate: AluGateId;
  readonly turretMode: CryoTurretMode;
  readonly labels: Readonly<
    Record<
      Locale,
      {
        readonly title: string;
        readonly shortTitle: string;
        readonly detail: string;
        readonly badge: string;
      }
    >
  >;
}

export const FHE_ACTIVITY_PHASES: readonly FheActivityPhaseSpec[] = [
  {
    id: "blind-encrypt",
    index: 0,
    stepCode: "01",
    durationSec: 7.5,
    accentHex: "#c084fc",
    recommendedGate: "ADD",
    turretMode: "encrypt-dispatch",
    labels: {
      en: {
        title: "Blind Encrypt",
        shortTitle: "Blind Encrypt",
        detail: "Shuttle & scrubber pods launch violet-gold ciphertexts",
        badge: "CLIENT ENC"
      },
      vi: {
        title: "Mã Hóa Dữ Liệu Mù",
        shortTitle: "Mã Hóa Mù",
        detail: "Tàu con thoi & vệ tinh phóng bản mã tím-vàng vào lõi",
        badge: "MÃ HÓA ĐẦU CUỐI"
      }
    }
  },
  {
    id: "homomorphic-op",
    index: 1,
    stepCode: "02",
    durationSec: 8.0,
    accentHex: "#f59e0b",
    recommendedGate: "MULT",
    turretMode: "track-homomorphic",
    labels: {
      en: {
        title: "Homomorphic Op",
        shortTitle: "Homomorphic Op",
        detail: "Cryo turrets track ciphertexts fusing in golden ALU rings",
        badge: "BLIND MULT"
      },
      vi: {
        title: "Tính Toán Trên Bản Mã",
        shortTitle: "Tính Bản Mã",
        detail: "Tháp laser bám quỹ đạo bản mã hòa trộn trong vòng vàng",
        badge: "NHÂN ĐỒNG CẤU"
      }
    }
  },
  {
    id: "bootstrap-scrub",
    index: 2,
    stepCode: "03",
    durationSec: 7.5,
    accentHex: "#22d3ee",
    recommendedGate: "BOOTSTRAP",
    turretMode: "laser-bootstrap",
    labels: {
      en: {
        title: "Bootstrap Scrub",
        shortTitle: "Bootstrap Scrub",
        detail: "Twin cryo-laser arms fire emerald-cyan PBS scrubbing beams",
        badge: "PBS REFRESH"
      },
      vi: {
        title: "Tái Tạo Ngân Sách Nhiễu",
        shortTitle: "Tái Tạo Nhiễu",
        detail: "Cặp tay laser lạnh bắn tia PBS xanh ngọc quét sạch nhiễu",
        badge: "LÀM MỚI PBS"
      }
    }
  },
  {
    id: "zero-exposure",
    index: 3,
    stepCode: "04",
    durationSec: 7.5,
    accentHex: "#34d399",
    recommendedGate: "CORE",
    turretMode: "seal-verify",
    labels: {
      en: {
        title: "Zero-Exposure",
        shortTitle: "Zero-Exposure",
        detail: "Emerald seal crowns core — shuttle docks 0B plaintext",
        badge: "0B PLAINTEXT"
      },
      vi: {
        title: "Bảo Mật Toàn Trình 100%",
        shortTitle: "Bảo Mật 100%",
        detail: "Ấn xanh ngọc phủ lõi — tàu con thoi hồi bến 0B bản rõ",
        badge: "0 BYTE BẢN RÕ"
      }
    }
  }
] as const;

export interface FheActivityDirectorState {
  readonly phaseId: FheActivityPhaseId;
  readonly autoCycle: boolean;
  readonly phaseElapsedSec: number;
  readonly cycleCount: number;
  readonly transitionCount: number;
}

export interface FheChoreographySample {
  readonly phaseId: FheActivityPhaseId;
  readonly phaseProgress: number;
  readonly turretMode: CryoTurretMode;
  readonly laserBeamIntensity: number;
  readonly scrubberOrbitSpeed: number;
  readonly containmentRingPulse: number;
  readonly shuttleProgress: number;
  readonly orbLaunchIntensity: number;
  readonly orbReturnIntensity: number;
  readonly fusionRingIntensity: number;
  readonly noiseRingLevel: number;
  readonly scrubLaserActive: boolean;
  readonly scrubLaserYNorm: number;
  readonly scrubLaserIntensity: number;
  readonly zeroExposureCrownIntensity: number;
  readonly consoleGlowHex: string;
  readonly clarityRatio: number;
}

export function getFheActivityPhase(phaseId: FheActivityPhaseId): FheActivityPhaseSpec {
  return FHE_ACTIVITY_PHASES.find((p) => p.id === phaseId) ?? FHE_ACTIVITY_PHASES[0];
}

export function getNextFheActivityPhaseId(phaseId: FheActivityPhaseId): FheActivityPhaseId {
  const current = getFheActivityPhase(phaseId);
  const nextIndex = (current.index + 1) % FHE_ACTIVITY_PHASES.length;
  return FHE_ACTIVITY_PHASES[nextIndex].id;
}

export function createInitialFheActivityState(
  initialPhase: FheActivityPhaseId = "blind-encrypt",
  autoCycle = true
): FheActivityDirectorState {
  return {
    phaseId: initialPhase,
    autoCycle,
    phaseElapsedSec: 0,
    cycleCount: 0,
    transitionCount: 0
  };
}

export function selectFheActivityPhase(
  state: FheActivityDirectorState,
  phaseId: FheActivityPhaseId,
  options?: { readonly keepAutoCycle?: boolean }
): FheActivityDirectorState {
  const nextAuto = options?.keepAutoCycle ? state.autoCycle : false;
  return {
    ...state,
    phaseId,
    autoCycle: nextAuto,
    phaseElapsedSec: 0,
    transitionCount: state.transitionCount + 1
  };
}

export function toggleFheAutoCycle(state: FheActivityDirectorState): FheActivityDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle
  };
}

export function advanceFheActivityState(
  state: FheActivityDirectorState,
  rawDtSec: number
): FheActivityDirectorState {
  const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(0.05, rawDtSec) : 0;
  if (dt <= 0) return state;

  const currentSpec = getFheActivityPhase(state.phaseId);
  const nextElapsed = state.phaseElapsedSec + dt;

  if (!state.autoCycle) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed
    };
  }

  if (nextElapsed < currentSpec.durationSec) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed
    };
  }

  const nextId = getNextFheActivityPhaseId(state.phaseId);
  const wrapped = nextId === FHE_ACTIVITY_PHASES[0].id;
  return {
    ...state,
    phaseId: nextId,
    phaseElapsedSec: nextElapsed - currentSpec.durationSec,
    cycleCount: state.cycleCount + (wrapped ? 1 : 0),
    transitionCount: state.transitionCount + 1
  };
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function sampleFheChoreography(
  state: FheActivityDirectorState,
  elapsedSec: number
): FheChoreographySample {
  const spec = getFheActivityPhase(state.phaseId);
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const phaseProgress = clamp01(
    spec.durationSec > 0 ? (state.phaseElapsedSec % spec.durationSec) / spec.durationSec : 0
  );

  if (state.phaseId === "blind-encrypt") {
    const shuttleOsc = 0.22 + 0.52 * (0.5 + 0.5 * Math.sin(safeElapsed * 0.85 - 0.5));
    return {
      phaseId: state.phaseId,
      phaseProgress,
      turretMode: "encrypt-dispatch",
      laserBeamIntensity: 0.42 + 0.14 * Math.sin(safeElapsed * 3.2),
      scrubberOrbitSpeed: 0.72,
      containmentRingPulse: 0.82 + 0.18 * Math.sin(safeElapsed * 3.6),
      shuttleProgress: clamp01(shuttleOsc),
      orbLaunchIntensity: 1.0,
      orbReturnIntensity: 0.08,
      fusionRingIntensity: 0.28,
      noiseRingLevel: 0.24 + 0.08 * Math.sin(safeElapsed * 1.4),
      scrubLaserActive: false,
      scrubLaserYNorm: 1.0,
      scrubLaserIntensity: 0.0,
      zeroExposureCrownIntensity: 0.34,
      consoleGlowHex: "#c084fc",
      clarityRatio: 0.78
    };
  }

  if (state.phaseId === "homomorphic-op") {
    const ramp = 0.56 + 0.38 * (0.5 + 0.5 * Math.sin(safeElapsed * 0.9 - 0.6));
    return {
      phaseId: state.phaseId,
      phaseProgress,
      turretMode: "track-homomorphic",
      laserBeamIntensity: 0.56 + 0.16 * Math.sin(safeElapsed * 4.0),
      scrubberOrbitSpeed: 1.25,
      containmentRingPulse: 0.9 + 0.1 * Math.sin(safeElapsed * 4.8),
      shuttleProgress: 0.68,
      orbLaunchIntensity: 0.52,
      orbReturnIntensity: 0.1,
      fusionRingIntensity: 1.0,
      noiseRingLevel: clamp01(ramp),
      scrubLaserActive: false,
      scrubLaserYNorm: 1.0,
      scrubLaserIntensity: 0.08,
      zeroExposureCrownIntensity: 0.42,
      consoleGlowHex: "#f59e0b",
      clarityRatio: 0.22
    };
  }

  if (state.phaseId === "bootstrap-scrub") {
    // Periodic smooth downward laser sweep every 3.4 seconds so action phase is ALWAYS visibly sweeping!
    const sweepCycle = (safeElapsed * 0.34 + 0.28) % 1.0;
    const sweepYNorm = 1.0 - sweepCycle;
    const scrubWave = Math.sin(sweepCycle * Math.PI);
    const scrubbedNoise = clamp01(0.84 * sweepYNorm + 0.12 * (1 - sweepYNorm));
    return {
      phaseId: state.phaseId,
      phaseProgress,
      turretMode: "laser-bootstrap",
      laserBeamIntensity: 0.94 + 0.06 * scrubWave,
      scrubberOrbitSpeed: 1.55,
      containmentRingPulse: 1.0,
      shuttleProgress: 0.54,
      orbLaunchIntensity: 0.34,
      orbReturnIntensity: 0.28,
      fusionRingIntensity: 0.48,
      noiseRingLevel: scrubbedNoise,
      scrubLaserActive: true,
      scrubLaserYNorm: sweepYNorm,
      scrubLaserIntensity: 0.78 + 0.22 * scrubWave,
      zeroExposureCrownIntensity: 0.62,
      consoleGlowHex: "#22d3ee",
      clarityRatio: clamp01(1.0 - sweepYNorm * 0.65)
    };
  }

  // "zero-exposure"
  const returnOsc = 0.32 + 0.54 * (0.5 + 0.5 * Math.sin(safeElapsed * 0.75 + 0.4));
  return {
    phaseId: "zero-exposure",
    phaseProgress,
    turretMode: "seal-verify",
    laserBeamIntensity: 0.44 + 0.12 * Math.sin(safeElapsed * 2.4),
    scrubberOrbitSpeed: 0.62,
    containmentRingPulse: 0.76 + 0.2 * Math.sin(safeElapsed * 2.6),
    shuttleProgress: clamp01(returnOsc),
    orbLaunchIntensity: 0.16,
    orbReturnIntensity: 1.0,
    fusionRingIntensity: 0.34,
    noiseRingLevel: 0.14 + 0.04 * Math.sin(safeElapsed * 1.6),
    scrubLaserActive: false,
    scrubLaserYNorm: 1.0,
    scrubLaserIntensity: 0.14,
    zeroExposureCrownIntensity: 1.0,
    consoleGlowHex: "#34d399",
    clarityRatio: 1.0
  };
}
