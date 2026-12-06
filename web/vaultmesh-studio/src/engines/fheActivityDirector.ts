import type { AluGateId, Locale } from "../engine/types";

export type FheActivityPhaseId =
  | "blind-encrypt"
  | "homomorphic-op"
  | "bootstrap-scrub"
  | "zero-exposure";

export type EngineerPostureMode =
  | "encrypt-dispatch"
  | "monitor-compute"
  | "trigger-bootstrap"
  | "verify-seal";

export interface FheActivityPhaseSpec {
  readonly id: FheActivityPhaseId;
  readonly index: number;
  readonly stepCode: string;
  readonly durationSec: number;
  readonly accentHex: string;
  readonly recommendedGate: AluGateId;
  readonly posture: EngineerPostureMode;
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
    posture: "encrypt-dispatch",
    labels: {
      en: {
        title: "Blind Encrypt",
        shortTitle: "Blind Encrypt",
        detail: "Violet-gold ciphertexts launch into cryo core",
        badge: "CLIENT ENC"
      },
      vi: {
        title: "Mã Hóa Dữ Liệu Mù",
        shortTitle: "Mã Hóa Mù",
        detail: "Bản mã tím-vàng bay từ bảng điều khiển vào lõi",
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
    posture: "monitor-compute",
    labels: {
      en: {
        title: "Homomorphic Op",
        shortTitle: "Homomorphic Op",
        detail: "Ciphertexts fuse in golden ALU rings blindly",
        badge: "BLIND MULT"
      },
      vi: {
        title: "Tính Toán Trên Bản Mã",
        shortTitle: "Tính Bản Mã",
        detail: "Bản mã hòa trộn trong vòng tính toán vàng",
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
    posture: "trigger-bootstrap",
    labels: {
      en: {
        title: "Bootstrap Scrub",
        shortTitle: "Bootstrap Scrub",
        detail: "Cyan PBS laser sweeps tower back to emerald",
        badge: "PBS REFRESH"
      },
      vi: {
        title: "Tái Tạo Ngân Sách Nhiễu",
        shortTitle: "Tái Tạo Nhiễu",
        detail: "Tia laser PBS xanh lơ quét sạch nhiễu về xanh ngọc",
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
    posture: "verify-seal",
    labels: {
      en: {
        title: "Zero-Exposure",
        shortTitle: "Zero-Exposure",
        detail: "Emerald seal crowns reactor — 0B plaintext",
        badge: "0B PLAINTEXT"
      },
      vi: {
        title: "Bảo Mật Toàn Trình 100%",
        shortTitle: "Bảo Mật 100%",
        detail: "Ấn xanh ngọc phủ đỉnh lõi — 0 byte bản rõ",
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
  readonly posture: EngineerPostureMode;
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
    return {
      phaseId: state.phaseId,
      phaseProgress,
      posture: "encrypt-dispatch",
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
      posture: "monitor-compute",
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
      posture: "trigger-bootstrap",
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
  return {
    phaseId: "zero-exposure",
    phaseProgress,
    posture: "verify-seal",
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
