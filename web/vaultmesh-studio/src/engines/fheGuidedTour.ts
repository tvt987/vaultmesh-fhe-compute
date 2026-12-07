import type { Locale } from "../engine/types";
import type { FheActivityPhaseId } from "./fheActivityDirector";

export type FheTourStopId =
  | "cryo-laser-console"
  | "reactor-core"
  | "bootstrap-tower"
  | "vault-overview";

export interface Vec3Mutable {
  x: number;
  y: number;
  z: number;
}

export type Vec3Tuple = readonly [number, number, number];

export interface FheTourStopSpec {
  readonly id: FheTourStopId;
  readonly index: number;
  readonly stepCode: string;
  readonly pos: Vec3Tuple;
  readonly look: Vec3Tuple;
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
  readonly driftRadius: number;
  readonly recommendedPhaseId: FheActivityPhaseId;
  readonly labels: Readonly<
    Record<
      Locale,
      {
        readonly title: string;
        readonly shortTitle: string;
        readonly caption: string;
      }
    >
  >;
}

export const FHE_GUIDED_TOUR_STOPS: readonly FheTourStopSpec[] = [
  {
    id: "cryo-laser-console",
    index: 0,
    stepCode: "01",
    pos: [-2.12, 1.05, 5.65],
    look: [-4.12, -0.52, 0.94],
    glideDurationSec: 1.45,
    dwellDurationSec: 4.8,
    driftRadius: 0.14,
    recommendedPhaseId: "blind-encrypt",
    labels: {
      en: {
        title: "01 Cryo-Laser Bootstrapping Arm & Noise Console",
        shortTitle: "01 Cryo-Laser",
        caption: "Articulated copper-gold cryo-laser turret & live RLWE noise-budget monolith"
      },
      vi: {
        title: "01 Tay Laser Bootstrap Lạnh & Bảng Dư Địa Nhiễu",
        shortTitle: "01 Tay Laser",
        caption: "Tháp phát tia laser lạnh đồng-vàng & bảng giám sát dư địa nhiễu RLWE"
      }
    }
  },
  {
    id: "reactor-core",
    index: 1,
    stepCode: "02",
    pos: [2.85, 1.82, 4.95],
    look: [0.0, 0.34, 0.0],
    glideDurationSec: 1.8,
    dwellDurationSec: 4.8,
    driftRadius: 0.22,
    recommendedPhaseId: "homomorphic-op",
    labels: {
      en: {
        title: "02 Encrypted Ciphertext Reactor Core",
        shortTitle: "02 Core",
        caption: "Frosted quartz modulus column, golden Ring-LWE rings & scrubber pods"
      },
      vi: {
        title: "02 Lõi Phản Ứng Bản Mã Đồng Cấu",
        shortTitle: "02 Lõi Mã",
        caption: "Trụ thạch anh mô-đun, vòng Ring-LWE vàng & vệ tinh quét nhiễu"
      }
    }
  },
  {
    id: "bootstrap-tower",
    index: 2,
    stepCode: "03",
    pos: [5.82, 2.12, -4.62],
    look: [0.48, 0.18, -0.32],
    glideDurationSec: 2.0,
    dwellDurationSec: 4.8,
    driftRadius: 0.24,
    recommendedPhaseId: "bootstrap-scrub",
    labels: {
      en: {
        title: "03 Twin Cryo-Laser PBS Gate & Noise Tower",
        shortTitle: "03 Bootstrap",
        caption: "Dual articulated cryo-laser emitters scrubbing ciphertext noise to emerald"
      },
      vi: {
        title: "03 Cặp Tay Laser PBS & Tháp Dư Địa Nhiễu",
        shortTitle: "03 Bootstrap",
        caption: "Cặp đầu phát laser lạnh bắn tia xanh ngọc quét sạch nhiễu tích lũy"
      }
    }
  },
  {
    id: "vault-overview",
    index: 3,
    stepCode: "04",
    pos: [0.22, 3.45, 11.65],
    look: [-0.38, 0.16, 0.05],
    glideDurationSec: 2.1,
    dwellDurationSec: 5.0,
    driftRadius: 0.28,
    recommendedPhaseId: "zero-exposure",
    labels: {
      en: {
        title: "04 Full FHE Vault Chamber Overview",
        shortTitle: "04 Overview",
        caption: "Full zero-plaintext RLWE vault with twin cryo turrets & emerald crown"
      },
      vi: {
        title: "04 Toàn Cảnh Buồng Lõi Mật Mã FHE",
        shortTitle: "04 Toàn Cảnh",
        caption: "Toàn cảnh buồng tính toán 0 byte bản rõ cùng cặp tháp laser & ấn ngọc"
      }
    }
  }
] as const;

export interface FheGuidedTourState {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly fromPos: Vec3Tuple;
  readonly fromLook: Vec3Tuple;
  readonly phase: "gliding" | "dwelling";
  readonly phaseElapsedSec: number;
  readonly transitionCount: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Perlin's quintic C2-continuous smoothstep:
 * f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0 (zero jerk on camera glides).
 */
export function smootherstepC2(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Wraps angle delta into [-PI, PI] so spherical azimuth sweeps along the shortest arc.
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function getFheTourStop(index: number): FheTourStopSpec {
  const count = FHE_GUIDED_TOUR_STOPS.length;
  const safe = ((Math.trunc(index) % count) + count) % count;
  return FHE_GUIDED_TOUR_STOPS[safe];
}

export function createInitialFheTourState(): FheGuidedTourState {
  const first = FHE_GUIDED_TOUR_STOPS[0];
  return {
    active: false,
    stopIndex: 0,
    fromPos: first.pos,
    fromLook: first.look,
    phase: "dwelling",
    phaseElapsedSec: 0,
    transitionCount: 0
  };
}

export function startFheGuidedTour(
  fromPos: Vec3Tuple,
  fromLook: Vec3Tuple,
  startIndex = 0
): FheGuidedTourState {
  const target = getFheTourStop(startIndex);
  return {
    active: true,
    stopIndex: target.index,
    fromPos: [fromPos[0], fromPos[1], fromPos[2]],
    fromLook: [fromLook[0], fromLook[1], fromLook[2]],
    phase: "gliding",
    phaseElapsedSec: 0,
    transitionCount: 1
  };
}

export function jumpFheTourStop(
  state: FheGuidedTourState,
  fromPos: Vec3Tuple,
  fromLook: Vec3Tuple,
  nextIndex: number
): FheGuidedTourState {
  const target = getFheTourStop(nextIndex);
  return {
    active: true,
    stopIndex: target.index,
    fromPos: [fromPos[0], fromPos[1], fromPos[2]],
    fromLook: [fromLook[0], fromLook[1], fromLook[2]],
    phase: "gliding",
    phaseElapsedSec: 0,
    transitionCount: state.transitionCount + 1
  };
}

export function cancelFheGuidedTour(state: FheGuidedTourState): FheGuidedTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false
  };
}

export function advanceFheTourState(
  state: FheGuidedTourState,
  rawDtSec: number
): FheGuidedTourState {
  if (!state.active) return state;
  const dt = Number.isFinite(rawDtSec) && rawDtSec > 0 ? Math.min(0.05, rawDtSec) : 0;
  if (dt <= 0) return state;

  const stop = getFheTourStop(state.stopIndex);
  const nextElapsed = state.phaseElapsedSec + dt;

  if (state.phase === "gliding") {
    if (nextElapsed < stop.glideDurationSec) {
      return {
        ...state,
        phaseElapsedSec: nextElapsed
      };
    }
    return {
      ...state,
      phase: "dwelling",
      phaseElapsedSec: nextElapsed - stop.glideDurationSec
    };
  }

  // Dwelling phase
  if (nextElapsed < stop.dwellDurationSec) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed
    };
  }

  const nextStop = getFheTourStop(state.stopIndex + 1);
  return {
    active: true,
    stopIndex: nextStop.index,
    fromPos: stop.pos,
    fromLook: stop.look,
    phase: "gliding",
    phaseElapsedSec: nextElapsed - stop.dwellDurationSec,
    transitionCount: state.transitionCount + 1
  };
}

/**
 * Evaluates C2 smoothstep spherical camera position & lookAt target with ZERO allocations.
 * Uses spherical coordinates around the interpolated lookAt target so arcs glide cleanly
 * around the central FHE quartz reactor column without clipping through it.
 */
export function sampleFheTourCamera(
  state: FheGuidedTourState,
  elapsedSec: number,
  outPos: Vec3Mutable,
  outLook: Vec3Mutable
): void {
  const stop = getFheTourStop(state.stopIndex);
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;

  if (state.phase === "gliding") {
    const rawT = stop.glideDurationSec > 0 ? state.phaseElapsedSec / stop.glideDurationSec : 1;
    const u = smootherstepC2(rawT);

    // 1. C2 interpolate lookAt target
    const lx = state.fromLook[0] + (stop.look[0] - state.fromLook[0]) * u;
    const ly = state.fromLook[1] + (stop.look[1] - state.fromLook[1]) * u;
    const lz = state.fromLook[2] + (stop.look[2] - state.fromLook[2]) * u;
    outLook.x = lx;
    outLook.y = ly;
    outLook.z = lz;

    // 2. Convert start & end offsets into spherical (radius, azimuth theta, polar phi)
    const fx = state.fromPos[0] - state.fromLook[0];
    const fy = state.fromPos[1] - state.fromLook[1];
    const fz = state.fromPos[2] - state.fromLook[2];
    const fromR = Math.max(0.5, Math.hypot(fx, fy, fz));
    const fromTheta = Math.atan2(fx, fz);
    const fromPhi = Math.acos(Math.max(-0.98, Math.min(0.98, fy / fromR)));

    const tx = stop.pos[0] - stop.look[0];
    const ty = stop.pos[1] - stop.look[1];
    const tz = stop.pos[2] - stop.look[2];
    const toR = Math.max(0.5, Math.hypot(tx, ty, tz));
    const toTheta = Math.atan2(tx, tz);
    const toPhi = Math.acos(Math.max(-0.98, Math.min(0.98, ty / toR)));

    const dTheta = shortestAngleDelta(fromTheta, toTheta);
    const curTheta = fromTheta + dTheta * u;
    const curPhi = fromPhi + (toPhi - fromPhi) * u;
    // Slight outward radial arc swell during wide sweeps keeps reactor core unobstructed
    const arcSwell = Math.sin(u * Math.PI) * Math.min(0.85, Math.abs(dTheta) * 0.32);
    const curR = fromR + (toR - fromR) * u + arcSwell;
    const sinPhi = Math.sin(curPhi);

    outPos.x = lx + Math.sin(curTheta) * sinPhi * curR;
    outPos.y = Math.max(0.55, ly + Math.cos(curPhi) * curR);
    outPos.z = lz + Math.cos(curTheta) * sinPhi * curR;
    return;
  }

  // Dwelling: gentle subtle orbital breath around the stop viewpoint
  const driftPhase = safeElapsed * 0.42;
  outLook.x = stop.look[0];
  outLook.y = stop.look[1];
  outLook.z = stop.look[2];

  outPos.x = stop.pos[0] + Math.sin(driftPhase) * stop.driftRadius;
  outPos.y = stop.pos[1] + Math.cos(driftPhase * 0.75) * (stop.driftRadius * 0.35);
  outPos.z = stop.pos[2] + (Math.cos(driftPhase) - 1) * (stop.driftRadius * 0.25);
}
