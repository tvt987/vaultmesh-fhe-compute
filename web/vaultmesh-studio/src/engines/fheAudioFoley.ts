import type { FheActivityPhaseId } from "./fheActivityDirector";

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): AudioParamLike;
  linearRampToValueAtTime(value: number, endTime: number): AudioParamLike;
  exponentialRampToValueAtTime(value: number, endTime: number): AudioParamLike;
  setTargetAtTime?(target: number, startTime: number, timeConstant: number): AudioParamLike;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike | void;
  disconnect(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  readonly detune: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
  onended: (() => void) | null;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: AudioContextState | string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void> | void;
  suspend(): Promise<void> | void;
  close(): Promise<void> | void;
}

export interface FheAudioTelemetry {
  readonly noiseRatio: number; // 0..1
  readonly circuitDepth: number; // 1..24
  readonly overflowed: boolean;
}

export interface FheAudioSnapshot {
  readonly enabled: boolean;
  readonly silenced: boolean;
  readonly supported: boolean;
  readonly contextCreated: boolean;
  readonly disposed: boolean;
  readonly chimeCount: number;
}

export interface FheAudioFoleyOptions {
  readonly createAudioContext?: () => AudioContextLike | null;
  readonly attachGlobalListeners?: boolean;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function defaultCreateAudioContext(): AudioContextLike | null {
  if (typeof globalThis === "undefined") return null;
  const w = globalThis as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (typeof Ctor !== "function") return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/**
 * Deterministic LCG noise buffer generator (zero external assets, 100% CSP-safe).
 */
function populateDeterministicNoise(data: Float32Array): void {
  let seed = 0x5f3759df;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    // Gentle pink-leaning smoothing to avoid harsh high-frequency fatigue
    data[i] = i > 0 ? data[i - 1] * 0.42 + white * 0.58 : white * 0.58;
  }
}

const BOOTSTRAP_ARPEGGIO_HZ: readonly number[] = [587.33, 880.0, 1174.66, 1479.98];

/**
 * Wave 19G Opt-In Procedural Web Audio FHE Ciphertext Reactor Foley Engine.
 * - Muted by default: creates ZERO AudioContext until user explicitly enables sound.
 * - Synthesizes crystalline containment-vault drone, circuit-depth modulated noise-budget hiss,
 *   and Bootstrapping Noise-Refresh harmonic chimes purely via Web Audio API.
 * - Auto-silences on tvt:pause-bg-webgl, document.hidden, docs drawer open, or dispose().
 */
export class FheAudioFoleyEngine {
  private readonly createAudioContext: () => AudioContextLike | null;
  private readonly attachGlobalListeners: boolean;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private droneFilter: BiquadFilterNodeLike | null = null;
  private droneGain: GainNodeLike | null = null;
  private hissFilter: BiquadFilterNodeLike | null = null;
  private hissGain: GainNodeLike | null = null;
  private droneOscA: OscillatorNodeLike | null = null;
  private droneOscB: OscillatorNodeLike | null = null;
  private droneOscC: OscillatorNodeLike | null = null;
  private hissSource: AudioBufferSourceNodeLike | null = null;

  private enabled = false;
  private supported = true;
  private disposed = false;
  private hiddenPaused = false;
  private bgWebglPaused = false;
  private externalPaused = false;
  private chimeCount = 0;

  private telemetry: FheAudioTelemetry = {
    noiseRatio: 0.28,
    circuitDepth: 11,
    overflowed: false
  };

  private listenersAttached = false;

  public constructor(options?: FheAudioFoleyOptions) {
    this.createAudioContext = options?.createAudioContext ?? defaultCreateAudioContext;
    this.attachGlobalListeners = options?.attachGlobalListeners ?? true;
    if (this.attachGlobalListeners) {
      this.attachLifecycleListeners();
    }
  }

  public getSnapshot(): FheAudioSnapshot {
    return {
      enabled: this.enabled,
      silenced: this.isSilenced(),
      supported: this.supported,
      contextCreated: this.ctx !== null,
      disposed: this.disposed,
      chimeCount: this.chimeCount
    };
  }

  public isSilenced(): boolean {
    return (
      this.disposed ||
      !this.enabled ||
      this.hiddenPaused ||
      this.bgWebglPaused ||
      this.externalPaused
    );
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (!next) {
      this.enabled = false;
      this.applySilenceState();
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      this.supported = false;
      return false;
    }

    this.enabled = true;
    this.applySilenceState();
    this.applyTelemetryParams();
    if (!this.isSilenced()) {
      this.playHarmonicPing(587.33, 0.032, 0.26);
    }
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setExternalPaused(paused: boolean): void {
    if (this.disposed || this.externalPaused === paused) return;
    this.externalPaused = paused;
    this.applySilenceState();
  }

  public updateTelemetry(next: FheAudioTelemetry): void {
    this.telemetry = {
      noiseRatio: clamp01(next.noiseRatio),
      circuitDepth: Math.max(1, Math.min(24, Number.isFinite(next.circuitDepth) ? next.circuitDepth : 11)),
      overflowed: Boolean(next.overflowed)
    };
    if (!this.ctx || this.isSilenced()) return;
    this.applyTelemetryParams();
  }

  public triggerBootstrapChime(): void {
    if (!this.ctx || this.isSilenced()) return;
    this.chimeCount += 1;
    const now = this.ctx.currentTime;
    for (let i = 0; i < BOOTSTRAP_ARPEGGIO_HZ.length; i++) {
      this.scheduleToneAt(
        BOOTSTRAP_ARPEGGIO_HZ[i],
        now + i * 0.062,
        0.042 - i * 0.005,
        0.38,
        i === 0 ? "triangle" : "sine"
      );
    }
  }

  public notifyPhaseTransition(phaseId: FheActivityPhaseId): void {
    if (!this.ctx || this.isSilenced()) return;
    if (phaseId === "bootstrap-scrub") {
      this.triggerBootstrapChime();
      return;
    }
    this.chimeCount += 1;
    const now = this.ctx.currentTime;
    if (phaseId === "blind-encrypt") {
      this.scheduleToneAt(440.0, now, 0.028, 0.24, "sine");
      this.scheduleToneAt(659.25, now + 0.055, 0.022, 0.28, "sine");
    } else if (phaseId === "homomorphic-op") {
      this.scheduleToneAt(523.25, now, 0.028, 0.24, "triangle");
      this.scheduleToneAt(783.99, now + 0.06, 0.024, 0.28, "sine");
    } else {
      // zero-exposure resolved emerald chord
      this.scheduleToneAt(587.33, now, 0.028, 0.34, "sine");
      this.scheduleToneAt(880.0, now + 0.05, 0.026, 0.36, "sine");
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx) return true;
    const created = this.createAudioContext();
    if (!created) return false;

    try {
      this.ctx = created;
      const now = created.currentTime;

      const master = created.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.connect(created.destination);
      this.masterGain = master;

      // Layer A: Crystalline Containment-Vault Drone (D2 + A2 + quiet D4 shimmer)
      const droneFilter = created.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.setValueAtTime(280, now);
      droneFilter.Q.setValueAtTime(1.4, now);

      const droneGain = created.createGain();
      droneGain.gain.setValueAtTime(0.05, now);

      droneFilter.connect(droneGain);
      droneGain.connect(master);

      const oscA = created.createOscillator();
      oscA.type = "sine";
      oscA.frequency.setValueAtTime(73.42, now);
      oscA.connect(droneFilter);

      const oscB = created.createOscillator();
      oscB.type = "triangle";
      oscB.frequency.setValueAtTime(110.0, now);
      oscB.detune.setValueAtTime(3.5, now);
      const oscBGain = created.createGain();
      oscBGain.gain.setValueAtTime(0.35, now);
      oscB.connect(oscBGain);
      oscBGain.connect(droneFilter);

      const oscC = created.createOscillator();
      oscC.type = "sine";
      oscC.frequency.setValueAtTime(293.66, now);
      const oscCGain = created.createGain();
      oscCGain.gain.setValueAtTime(0.14, now);
      oscC.connect(oscCGain);
      oscCGain.connect(droneFilter);

      oscA.start(now);
      oscB.start(now);
      oscC.start(now);

      this.droneFilter = droneFilter;
      this.droneGain = droneGain;
      this.droneOscA = oscA;
      this.droneOscB = oscB;
      this.droneOscC = oscC;

      // Layer B: Filtered Noise-Budget Hiss modulated by circuit depth & RLWE noise ratio
      const sampleRate = Math.max(8000, created.sampleRate || 44100);
      const bufferLen = Math.floor(sampleRate * 1.5);
      const noiseBuffer = created.createBuffer(1, bufferLen, sampleRate);
      populateDeterministicNoise(noiseBuffer.getChannelData(0));

      const hissSource = created.createBufferSource();
      hissSource.buffer = noiseBuffer;
      hissSource.loop = true;

      const hissFilter = created.createBiquadFilter();
      hissFilter.type = "bandpass";
      hissFilter.frequency.setValueAtTime(920, now);
      hissFilter.Q.setValueAtTime(3.0, now);

      const hissGain = created.createGain();
      hissGain.gain.setValueAtTime(0.008, now);

      hissSource.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(master);
      hissSource.start(now);

      this.hissSource = hissSource;
      this.hissFilter = hissFilter;
      this.hissGain = hissGain;
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  private applyTelemetryParams(): void {
    if (!this.ctx || !this.droneFilter || !this.droneGain || !this.hissFilter || !this.hissGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const depthNorm = clamp01((this.telemetry.circuitDepth - 1) / 23);
    const stress = clamp01(this.telemetry.noiseRatio * 0.65 + depthNorm * 0.35 + (this.telemetry.overflowed ? 0.25 : 0));

    const targetDroneCutoff = 240 + stress * 240;
    const targetHissFreq = 680 + depthNorm * 1150 + this.telemetry.noiseRatio * 680;
    const targetHissLevel = 0.004 + stress * 0.026;

    this.rampParam(this.droneFilter.frequency, targetDroneCutoff, now, 0.14);
    this.rampParam(this.droneGain.gain, 0.048 + stress * 0.018, now, 0.14);
    this.rampParam(this.hissFilter.frequency, targetHissFreq, now, 0.12);
    this.rampParam(this.hissGain.gain, targetHissLevel, now, 0.12);
  }

  private applySilenceState(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (this.isSilenced()) {
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      if (this.ctx.state === "running") {
        try {
          void this.ctx.suspend();
        } catch {
          // Ignore suspend failure in restricted contexts
        }
      }
    } else {
      if (this.ctx.state === "suspended") {
        try {
          void this.ctx.resume();
        } catch {
          // Ignore resume failure
        }
      }
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.85, now + 0.09);
      this.applyTelemetryParams();
    }
  }

  private rampParam(param: AudioParamLike, target: number, now: number, tc: number): void {
    if (typeof param.setTargetAtTime === "function") {
      param.setTargetAtTime(target, now, tc);
    } else {
      param.linearRampToValueAtTime(target, now + tc);
    }
  }

  private playHarmonicPing(freqHz: number, peakGain: number, durationSec: number): void {
    if (!this.ctx) return;
    this.scheduleToneAt(freqHz, this.ctx.currentTime, peakGain, durationSec, "sine");
  }

  private scheduleToneAt(
    freqHz: number,
    startTime: number,
    peakGain: number,
    durationSec: number,
    wave: OscillatorType
  ): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqHz, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), startTime + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.onended = () => {
        try {
          osc.disconnect();
          env.disconnect();
        } catch {
          // Safe cleanup
        }
      };
      osc.start(startTime);
      osc.stop(startTime + durationSec + 0.02);
    } catch {
      // Safe fallback
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === "undefined") return;
    this.hiddenPaused = document.hidden;
    this.applySilenceState();
  };

  private readonly handlePauseBgWebgl = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (paused === this.bgWebglPaused) return;
    this.bgWebglPaused = paused;
    this.applySilenceState();
  };

  private attachLifecycleListeners(): void {
    if (this.listenersAttached) return;
    if (typeof document !== "undefined") {
      this.hiddenPaused = document.hidden;
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("tvt:pause-bg-webgl", this.handlePauseBgWebgl);
    }
    this.listenersAttached = true;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;

    if (this.listenersAttached) {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", this.handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("tvt:pause-bg-webgl", this.handlePauseBgWebgl);
      }
      this.listenersAttached = false;
    }

    const stopNode = (node: { stop(): void; disconnect(): void } | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // Already stopped
      }
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    };

    stopNode(this.droneOscA);
    stopNode(this.droneOscB);
    stopNode(this.droneOscC);
    stopNode(this.hissSource);

    for (const node of [this.droneFilter, this.droneGain, this.hissFilter, this.hissGain, this.masterGain]) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Ignore close error
      }
      this.ctx = null;
    }

    this.droneOscA = null;
    this.droneOscB = null;
    this.droneOscC = null;
    this.hissSource = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.hissFilter = null;
    this.hissGain = null;
    this.masterGain = null;
  }
}
