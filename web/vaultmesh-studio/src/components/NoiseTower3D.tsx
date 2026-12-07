import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Compass, Minus, Plus, RefreshCw, Scissors, Sparkles, Volume2, VolumeX } from "lucide-react";
import type { AluGateId, CameraPreset, FheScheme, Locale, RingDegree } from "../engine/types";
import {
  advanceFheActivityState,
  FHE_ACTIVITY_PHASES,
  getFheActivityPhase,
  selectFheActivityPhase,
  type FheActivityDirectorState,
  type FheActivityPhaseId
} from "../engines/fheActivityDirector";
import { FheAudioFoleyEngine } from "../engines/fheAudioFoley";
import {
  advanceFheTourState,
  cancelFheGuidedTour,
  createInitialFheTourState,
  FHE_GUIDED_TOUR_STOPS,
  getFheTourStop,
  jumpFheTourStop,
  startFheGuidedTour,
  type FheGuidedTourState
} from "../engines/fheGuidedTour";
import type { TranslationPack } from "../i18n/translations";
import { StudioStageRuntime, type ChamberAtmospherePreset } from "../graphics";
import { FheCryoReactorController, type FheReactorPickAction } from "../graphics/fheReactorScene";

interface NoiseTower3DProps {
  locale: Locale;
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  targetDepth: number;
  noisePercent: number;
  remainingBudgetBits: number;
  effectiveLog2Q: number;
  bootstrapCount: number;
  overflowed: boolean;
  bootstrapPulse: number;
  cameraPreset: CameraPreset;
  onCameraChange: (preset: CameraPreset) => void;
  atmosphere: ChamberAtmospherePreset;
  onAtmosphereChange: (preset: ChamberAtmospherePreset) => void;
  cutawayEnabled: boolean;
  onToggleCutaway: () => void;
  activeGate: AluGateId;
  onScenePick: (pick: FheReactorPickAction) => void;
  activityState: FheActivityDirectorState;
  onSelectActivityPhase: (phaseId: FheActivityPhaseId) => void;
  onToggleActivityAutoCycle: () => void;
  onSyncActivityState: (next: FheActivityDirectorState) => void;
  paused?: boolean;
  docsOpen?: boolean;
  onTogglePause?: () => void;
  resetSignal?: number;
  onResetCamera?: () => void;
  t: TranslationPack;
}

export default function NoiseTower3D({
  locale,
  scheme,
  ringDegreeN,
  targetDepth,
  noisePercent,
  remainingBudgetBits,
  effectiveLog2Q,
  bootstrapCount,
  overflowed,
  bootstrapPulse,
  cameraPreset,
  onCameraChange,
  atmosphere,
  onAtmosphereChange,
  cutawayEnabled,
  onToggleCutaway,
  activeGate,
  onScenePick,
  activityState,
  onSelectActivityPhase,
  onToggleActivityAutoCycle,
  onSyncActivityState,
  paused = false,
  docsOpen = false,
  onTogglePause,
  resetSignal = 0,
  onResetCamera,
  t
}: NoiseTower3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const calloutRef = useRef<HTMLDivElement | null>(null);
  const calloutTitleRef = useRef<HTMLSpanElement | null>(null);
  const calloutBadgeRef = useRef<HTMLSpanElement | null>(null);
  const calloutSubRef = useRef<HTMLSpanElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [tourUi, setTourUi] = useState<{ active: boolean; stopIndex: number }>({
    active: false,
    stopIndex: 0
  });

  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const controllerRef = useRef<FheCryoReactorController | null>(null);
  const audioFoleyRef = useRef<FheAudioFoleyEngine | null>(null);
  const tourRef = useRef<FheGuidedTourState>(createInitialFheTourState());
  const onScenePickRef = useRef(onScenePick);
  onScenePickRef.current = onScenePick;
  const onSyncActivityStateRef = useRef(onSyncActivityState);
  onSyncActivityStateRef.current = onSyncActivityState;
  const directorRef = useRef<FheActivityDirectorState>(activityState);
  const lastReportedPhaseRef = useRef<FheActivityPhaseId>(activityState.phaseId);
  const prevAudioPhaseRef = useRef<FheActivityPhaseId>(activityState.phaseId);

  if (
    directorRef.current.phaseId !== activityState.phaseId ||
    directorRef.current.autoCycle !== activityState.autoCycle ||
    directorRef.current.transitionCount !== activityState.transitionCount
  ) {
    directorRef.current = activityState;
    lastReportedPhaseRef.current = activityState.phaseId;
  }

  const labelsRef = useRef({ paused: t.hudPausedGpu, reduced: t.hudReducedGpu });
  labelsRef.current = { paused: t.hudPausedGpu, reduced: t.hudReducedGpu };

  const stateRef = useRef({
    scheme,
    ringDegreeN,
    targetDepth,
    noisePercent,
    remainingBudgetBits,
    effectiveLog2Q,
    bootstrapCount,
    overflowed,
    cameraPreset,
    atmosphere,
    cutawayEnabled,
    activeGate,
    activityState
  });
  stateRef.current = {
    scheme,
    ringDegreeN,
    targetDepth,
    noisePercent,
    remainingBudgetBits,
    effectiveLog2Q,
    bootstrapCount,
    overflowed,
    cameraPreset,
    atmosphere,
    cutawayEnabled,
    activeGate,
    activityState: directorRef.current
  };

  const syncCalloutDom = () => {
    const ctrl = controllerRef.current;
    const container = containerRef.current;
    const box = calloutRef.current;
    if (!ctrl || !container || !box) return;
    const w = container.clientWidth || 960;
    const h = container.clientHeight || 620;
    const pin = ctrl.projectActiveCallout(w, h);
    if (!pin) {
      box.style.opacity = "0";
      box.style.pointerEvents = "none";
      return;
    }
    box.style.opacity = "1";
    box.style.transform = `translate3d(${Math.round(pin.cardX)}px, ${Math.round(pin.cardY)}px, 0)`;
    if (calloutTitleRef.current) calloutTitleRef.current.textContent = pin.title;
    if (calloutBadgeRef.current) calloutBadgeRef.current.textContent = pin.badge;
    if (calloutSubRef.current) calloutSubRef.current.textContent = pin.subtitle;
  };

  useEffect(() => {
    const ctrl = controllerRef.current;
    const rt = runtimeRef.current;
    if (!ctrl || !rt) return;
    ctrl.syncStateToScene(stateRef.current, rt.renderer);
    rt.renderSingleFrame(0);
    syncCalloutDom();
  }, [
    paused,
    scheme,
    ringDegreeN,
    targetDepth,
    noisePercent,
    remainingBudgetBits,
    effectiveLog2Q,
    bootstrapCount,
    overflowed,
    cameraPreset,
    atmosphere,
    cutawayEnabled,
    activeGate,
    activityState.phaseId,
    activityState.autoCycle,
    activityState.transitionCount
  ]);

  const cancelTourGracefully = () => {
    if (!tourRef.current.active) return;
    const cancelled = cancelFheGuidedTour(tourRef.current);
    tourRef.current = cancelled;
    controllerRef.current?.setTourState(cancelled);
    setTourUi({ active: false, stopIndex: cancelled.stopIndex });
  };

  useEffect(() => {
    const foley = new FheAudioFoleyEngine();
    audioFoleyRef.current = foley;
    return () => {
      foley.dispose();
      audioFoleyRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioFoleyRef.current?.setExternalPaused(paused || docsOpen);
  }, [paused, docsOpen]);

  useEffect(() => {
    audioFoleyRef.current?.updateTelemetry({
      noiseRatio: noisePercent / 100,
      circuitDepth: targetDepth,
      overflowed
    });
  }, [noisePercent, targetDepth, overflowed]);

  useEffect(() => {
    if (prevAudioPhaseRef.current !== activityState.phaseId) {
      prevAudioPhaseRef.current = activityState.phaseId;
      audioFoleyRef.current?.notifyPhaseTransition(activityState.phaseId);
    }
  }, [activityState.phaseId]);

  useEffect(() => {
    if (bootstrapPulse > 0) {
      controllerRef.current?.triggerBootstrapSweep();
      audioFoleyRef.current?.triggerBootstrapChime();
      const rt = runtimeRef.current;
      if (rt && (paused || rt.tierProfile.tier !== "balanced-swiftshader")) {
        rt.renderSingleFrame(0.016);
      }
    }
  }, [bootstrapPulse, paused]);

  useEffect(() => {
    if (resetSignal > 0) {
      cancelTourGracefully();
      controllerRef.current?.resetOrbit();
      const rt = runtimeRef.current;
      if (rt && (paused || rt.tierProfile.tier !== "balanced-swiftshader")) {
        rt.renderSingleFrame(0);
      }
      syncCalloutDom();
    }
  }, [resetSignal, paused]);

  useEffect(() => {
    runtimeRef.current?.notifyShaderTransition(2);
  }, [cutawayEnabled, atmosphere]);

  useEffect(() => {
    runtimeRef.current?.setUserPaused(paused);
  }, [paused, t.hudPausedGpu, t.hudReducedGpu]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 90);

    let runtime: StudioStageRuntime;
    try {
      runtime = new StudioStageRuntime({
        container,
        scene,
        camera,
        hasRaycast: true,
        heroSightlineTarget: { center: [0, 0.25, 0], radius: 1.25 },
        swiftshaderMinFrameIntervalMs: 135,
        swiftshaderMaxDpr: 0.72,
        pausedLabel: () => labelsRef.current.paused,
        reducedLabel: () => labelsRef.current.reduced,
        onHudTelemetry: (fpsText, state) => {
          const el = fpsPillRef.current;
          if (!el) return;
          el.textContent = fpsText;
          el.dataset.state = state;
        }
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const controller = new FheCryoReactorController(
      scene,
      camera,
      runtime.renderer,
      runtime.registry,
      runtime.tierProfile.shadowMapSize,
      stateRef.current
    );

    runtimeRef.current = runtime;
    controllerRef.current = controller;

    // Interactive orbit drag, raycast hover/click, and Rule 12 modifier-gated wheel zoom
    let dragging = false;
    let dragDistance = 0;
    let lastX = 0;
    let lastY = 0;

    const domEl = runtime.renderer.domElement;
    domEl.style.cursor = "grab";

    const computeNdc = (ev: PointerEvent): [number, number] => {
      const rect = domEl.getBoundingClientRect();
      const nx = ((ev.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = -((ev.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      return [nx, ny];
    };

    const onPointerDown = (ev: PointerEvent) => {
      dragging = true;
      dragDistance = 0;
      lastX = ev.clientX;
      lastY = ev.clientY;
      domEl.style.cursor = "grabbing";
    };

    let lastHoverRaycastMs = 0;

    const onPointerMove = (ev: PointerEvent) => {
      if (dragging) {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        dragDistance += Math.hypot(dx, dy);
        if (dragDistance > 3 && tourRef.current.active) {
          cancelTourGracefully();
        }
        controller.yawOffset += dx * 0.0075;
        controller.pitchOffset = Math.max(-1.8, Math.min(2.6, controller.pitchOffset + dy * 0.012));
        lastX = ev.clientX;
        lastY = ev.clientY;
        if (runtime.tierProfile.tier !== "balanced-swiftshader") {
          runtime.renderSingleFrame(0);
        }
        syncCalloutDom();
        return;
      }

      const now = performance.now();
      if (now - lastHoverRaycastMs < 60) return;
      const [nx, ny] = computeNdc(ev);
      if (nx < -1 || nx > 1 || ny < -1 || ny > 1) return;
      lastHoverRaycastMs = now;
      const hit = controller.raycastPick(nx, ny, runtime.scratch);
      const nextHover = hit ? hit.targetId : null;
      if (nextHover !== controller.hoveredPickId) {
        controller.hoveredPickId = nextHover;
        domEl.style.cursor = nextHover ? "pointer" : "grab";
        syncCalloutDom();
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      domEl.style.cursor = controller.hoveredPickId ? "pointer" : "grab";
      if (dragDistance < 6) {
        const [nx, ny] = computeNdc(ev);
        const hit = controller.raycastPick(nx, ny, runtime.scratch);
        if (hit) {
          controller.selectedPickId = hit.targetId;
          onScenePickRef.current(hit);
          syncCalloutDom();
        }
      }
    };

    const onPointerLeave = () => {
      if (controller.hoveredPickId !== null) {
        controller.hoveredPickId = null;
        syncCalloutDom();
      }
    };

    // Rule 12 Anti-Scroll-Trap: NEVER attach a non-passive wheel listener during bare scrolling!
    // Attach { passive: false } ONLY while Ctrl/Meta/Alt is held so bare wheel scrolls 100% natively
    // on Chromium's compositor thread with zero main-thread latency.
    const onPassiveWheelCancelTour = () => {
      if (tourRef.current.active) {
        cancelTourGracefully();
      }
    };

    const onWheel = (ev: WheelEvent) => {
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) {
        return;
      }
      ev.preventDefault();
      cancelTourGracefully();
      controller.adjustZoom(ev.deltaY * 0.0008);
      if (runtime.tierProfile.tier !== "balanced-swiftshader") {
        runtime.renderSingleFrame(0);
      }
      syncCalloutDom();
    };

    let modifierWheelAttached = false;
    const setModifierWheel = (active: boolean) => {
      if (active === modifierWheelAttached) return;
      modifierWheelAttached = active;
      if (active) {
        domEl.addEventListener("wheel", onWheel, { passive: false });
      } else {
        domEl.removeEventListener("wheel", onWheel);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) {
        setModifierWheel(true);
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey)) {
        setModifierWheel(false);
      }
    };
    const onWindowBlur = () => setModifierWheel(false);

    domEl.addEventListener("pointerdown", onPointerDown);
    domEl.addEventListener("pointerleave", onPointerLeave);
    domEl.addEventListener("wheel", onPassiveWheelCancelTour, { passive: true });
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);

    runtime.start((dt, elapsedSec, scratch) => {
      if (dt > 0) {
        if (tourRef.current.active) {
          let remaining =
            runtime.tierProfile.tier === "balanced-swiftshader"
              ? Math.min(0.18, Math.max(dt, runtime.lastWallDtSec))
              : dt;
          let nextTour = tourRef.current;
          const prevStopIdx = nextTour.stopIndex;
          while (remaining > 0.0001 && nextTour.active) {
            const step = remaining > 0.05 ? 0.05 : remaining;
            nextTour = advanceFheTourState(nextTour, step);
            remaining -= step;
          }
          tourRef.current = nextTour;
          controller.setTourState(nextTour);
          if (nextTour.stopIndex !== prevStopIdx) {
            const stopSpec = getFheTourStop(nextTour.stopIndex);
            setTourUi({ active: nextTour.active, stopIndex: nextTour.stopIndex });
            const syncedDir = selectFheActivityPhase(directorRef.current, stopSpec.recommendedPhaseId, {
              keepAutoCycle: false
            });
            directorRef.current = syncedDir;
            controller.setActivityState(syncedDir);
            lastReportedPhaseRef.current = syncedDir.phaseId;
            onSyncActivityStateRef.current(syncedDir);
            if (stopSpec.recommendedPhaseId === "bootstrap-scrub") {
              controller.triggerBootstrapSweep();
            }
          }
        } else {
          const nextDirector = advanceFheActivityState(directorRef.current, dt);
          directorRef.current = nextDirector;
          controller.setActivityState(nextDirector);
          if (nextDirector.phaseId !== lastReportedPhaseRef.current) {
            lastReportedPhaseRef.current = nextDirector.phaseId;
            onSyncActivityStateRef.current(nextDirector);
          }
        }
      }
      controller.updateFrame(dt, elapsedSec, scratch);
      if (controller.hoveredPickId || controller.selectedPickId) {
        syncCalloutDom();
      }
    });

    return () => {
      domEl.removeEventListener("pointerdown", onPointerDown);
      domEl.removeEventListener("pointerleave", onPointerLeave);
      domEl.removeEventListener("wheel", onPassiveWheelCancelTour);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      setModifierWheel(false);
      runtimeRef.current = null;
      controllerRef.current = null;
      runtime.dispose();
    };
  }, []);

  const handleZoomStep = (delta: number) => {
    cancelTourGracefully();
    controllerRef.current?.adjustZoom(delta);
    const rt = runtimeRef.current;
    if (rt && (paused || rt.tierProfile.tier !== "balanced-swiftshader")) {
      rt.renderSingleFrame(0);
    }
    syncCalloutDom();
  };

  const handleToggleTour = () => {
    if (tourRef.current.active) {
      cancelTourGracefully();
      return;
    }
    const pose = controllerRef.current?.getCameraPose() ?? {
      pos: [0.35, 2.55, 11.15] as const,
      look: [-0.82, 0.24, 0.05] as const
    };
    const started = startFheGuidedTour(pose.pos, pose.look, 0);
    tourRef.current = started;
    controllerRef.current?.setTourState(started);
    setTourUi({ active: true, stopIndex: started.stopIndex });

    const firstStop = getFheTourStop(started.stopIndex);
    const syncedDir = selectFheActivityPhase(directorRef.current, firstStop.recommendedPhaseId, {
      keepAutoCycle: false
    });
    directorRef.current = syncedDir;
    controllerRef.current?.setActivityState(syncedDir);
    lastReportedPhaseRef.current = syncedDir.phaseId;
    onSyncActivityState(syncedDir);

    const rt = runtimeRef.current;
    if (rt && (paused || rt.tierProfile.tier !== "balanced-swiftshader")) {
      rt.renderSingleFrame(0.016);
    }
  };

  const handleSelectPhaseFromBar = (phaseId: FheActivityPhaseId) => {
    onSelectActivityPhase(phaseId);
    if (tourRef.current.active && controllerRef.current) {
      const matching = FHE_GUIDED_TOUR_STOPS.find((s) => s.recommendedPhaseId === phaseId);
      if (matching) {
        const pose = controllerRef.current.getCameraPose();
        const jumped = jumpFheTourStop(tourRef.current, pose.pos, pose.look, matching.index);
        tourRef.current = jumped;
        controllerRef.current.setTourState(jumped);
        setTourUi({ active: true, stopIndex: jumped.stopIndex });
      }
    }
  };

  const handleToggleSound = () => {
    const next = audioFoleyRef.current?.toggle() ?? false;
    setSoundEnabled(next);
  };

  const coreColorCss = overflowed || noisePercent >= 84
    ? "#F43F5E"
    : noisePercent >= 56
      ? "#A855F7"
      : "#4F46E5";

  const atmosphereLabel =
    atmosphere === "amethyst-lab"
      ? t.atmoAmethyst
      : atmosphere === "copper-forge"
        ? t.atmoCopper
        : t.atmoCryo;

  const activePhaseSpec = getFheActivityPhase(activityState.phaseId);
  const activePhaseCopy = activePhaseSpec.labels[locale];
  const activeTourStop = getFheTourStop(tourUi.stopIndex);
  const activeTourCopy = activeTourStop.labels[locale];

  return (
    <div className="vm-stage-wrap" data-testid="hero-3d-stage">
      {webglFailed ? (
        <svg
          viewBox="0 0 800 540"
          className="vm-stage-canvas"
          role="img"
          aria-label={t.tower3dTitle}
        >
          <rect width="800" height="540" fill="#100C19" />
          <ellipse cx="400" cy="430" rx="250" ry="44" fill="none" stroke="#D98A5F" strokeOpacity="0.45" strokeWidth="2" />
          <ellipse cx="400" cy="260" rx="190" ry="58" fill="none" stroke="#A855F7" strokeOpacity="0.55" strokeWidth="2" />
          <rect x="330" y="96" width="140" height="310" rx="22" fill="#191326" fillOpacity="0.72" stroke="#C084FC" strokeWidth="2" />
          <rect
            x="344"
            y={396 - Math.max(24, (Math.min(100, noisePercent) / 100) * 288)}
            width="112"
            height={Math.max(24, (Math.min(100, noisePercent) / 100) * 288)}
            rx="12"
            fill={coreColorCss}
            fillOpacity="0.86"
          />
          <line x1="305" y1="108" x2="495" y2="108" stroke="#F43F5E" strokeDasharray="6 4" strokeWidth="2.5" />
          <text x="508" y="113" fill="#FDA4AF" fontSize="12" fontFamily="JetBrains Mono, monospace">
            Q/2 CEILING
          </text>
          <text x="400" y="510" textAnchor="middle" fill="#CBD5E1" fontSize="12" fontFamily="JetBrains Mono, monospace">
            {t.fallbackNotice}
          </text>
        </svg>
      ) : (
        <div ref={containerRef} className="vm-stage-canvas" />
      )}

      {/* Single Dynamic Hover / Selection Callout Pin (zero label soup, direct DOM ref) */}
      <div
        ref={calloutRef}
        className="vm-callout-pin"
        style={{ opacity: 0, pointerEvents: "none" }}
        aria-live="off"
      >
        <div className="vm-callout-head">
          <span ref={calloutTitleRef} className="vm-callout-title" />
          <span ref={calloutBadgeRef} className="vm-callout-badge" />
        </div>
        <span ref={calloutSubRef} className="vm-callout-sub" />
      </div>

      {/* Top HUD Overlay (Zero glass blur — Rule 11 compliant!) */}
      <div className="vm-stage-hud-top">
        <div className="vm-stage-cameras" role="group" aria-label="Camera Presets">
          {(
            [
              { id: "HERO", label: t.camHero },
              { id: "NOISE_MACRO", label: t.camMacro },
              { id: "ALU_CIRCUIT", label: t.camCircuit },
              { id: "TOP_RING", label: t.camTop }
            ] as const
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                cancelTourGracefully();
                onCameraChange(cam.id);
              }}
              className={`vm-cam-btn ${!tourUi.active && cameraPreset === cam.id ? "vm-cam-btn-active" : ""}`}
              data-cam-preset={cam.id}
            >
              {cam.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleCutaway}
            aria-pressed={cutawayEnabled}
            className={`vm-cam-btn ${cutawayEnabled ? "vm-cam-btn-copper" : ""}`}
            data-testid="btn-cutaway-toggle"
          >
            <Scissors size={11} /> {t.btnCutaway}
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(-0.14)}
            className="vm-cam-btn vm-cam-icon-btn"
            aria-label={t.hudZoomIn}
            title={t.hudZoomIn}
          >
            <Plus size={12} />
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(0.14)}
            className="vm-cam-btn vm-cam-icon-btn"
            aria-label={t.hudZoomOut}
            title={t.hudZoomOut}
          >
            <Minus size={12} />
          </button>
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
              cancelTourGracefully();
              onCameraChange("HERO");
              controllerRef.current?.resetOrbit();
              runtimeRef.current?.renderSingleFrame(0);
              onResetCamera?.();
            }}
            className="vm-cam-btn"
            title="R"
          >
            {t.hudResetCam}
          </button>
        </div>

        <div className="vm-hud-right-pills">
          <div className="vm-stage-cameras" role="group" aria-label="Lighting Presets">
            {(
              [
                { id: "amethyst-lab", label: t.atmoAmethyst },
                { id: "copper-forge", label: t.atmoCopper },
                { id: "cryo-indigo", label: t.atmoCryo }
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onAtmosphereChange(preset.id)}
                className={`vm-cam-btn ${atmosphere === preset.id ? "vm-cam-btn-copper" : ""}`}
                data-lighting-preset={preset.id}
              >
                <Sparkles size={10} /> {preset.label}
              </button>
            ))}
          </div>

          <div className="vm-stage-cameras vm-stage-tour-audio" role="group" aria-label="Tour and Foley Audio">
            <button
              type="button"
              onClick={handleToggleTour}
              aria-pressed={tourUi.active}
              className={`vm-cam-btn ${tourUi.active ? "vm-cam-btn-cyan" : ""}`}
              data-testid="btn-guided-tour"
              title={tourUi.active ? t.tourCancelHint : activeTourCopy.title}
            >
              <Compass size={11} />
              <span>
                {tourUi.active
                  ? `${t.btnTour} ${activeTourStop.stepCode}/0${FHE_GUIDED_TOUR_STOPS.length}`
                  : t.btnTour}
              </span>
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              aria-label={t.soundAriaLabel}
              className={`vm-cam-btn ${soundEnabled ? "vm-cam-btn-emerald" : ""}`}
              data-testid="btn-audio-foley"
            >
              {soundEnabled ? <Volume2 size={11} /> : <VolumeX size={11} />}
              <span>{soundEnabled ? t.btnSoundOn : t.btnSoundOff}</span>
            </button>
          </div>

          {!webglFailed && (
            <span
              ref={fpsPillRef}
              className="vm-pill stage-fps-pill"
              data-testid="stage-fps-pill"
              data-state="live"
              aria-live="off"
            >
              60 FPS · 1.8ms | SW
            </span>
          )}
        </div>
      </div>

      {/* Bottom Telemetry Strip + FHE Reactor Living Compute Activity Bar */}
      <div className="vm-stage-hud-bottom">
        <div className="vm-stage-telemetry-row">
          <span className="vm-stage-telemetry" data-testid="hud-live-status">
            {scheme} · N={ringDegreeN} · L={targetDepth} · {noisePercent.toFixed(1)}% Q · {atmosphereLabel} ·{" "}
            {cutawayEnabled ? t.cutawayOpen : t.cutawaySealed} · {activeGate}
          </span>
          {tourUi.active ? (
            <span
              className="vm-stage-telemetry vm-stage-telemetry-tour"
              data-testid="hud-tour-stop"
            >
              {t.tourLabelPrefix} {activeTourStop.stepCode}/0{FHE_GUIDED_TOUR_STOPS.length} · {activeTourCopy.title}
            </span>
          ) : (
            <span className="vm-stage-telemetry">
              {t.hudBudgetLabel}: {remainingBudgetBits.toFixed(1)}/{effectiveLog2Q.toFixed(0)}b · {t.hudZoomHint}
            </span>
          )}
        </div>

        <div
          className="vm-living-bar"
          role="region"
          aria-label={t.livingBarAria}
          data-testid="fhe-living-compute-bar"
          data-active-phase={activityState.phaseId}
        >
          <div className="vm-living-meta">
            <span
              className="vm-living-dot"
              style={{ backgroundColor: activePhaseSpec.accentHex }}
              aria-hidden="true"
            />
            <span className="vm-living-badge">{activePhaseCopy.badge}</span>
            <span className="vm-living-detail">{activePhaseCopy.detail}</span>
          </div>

          <div className="vm-living-controls">
            <div className="vm-living-phases" role="group" aria-label={t.livingBarTitle}>
              {FHE_ACTIVITY_PHASES.map((phase) => {
                const isActive = activityState.phaseId === phase.id;
                const copy = phase.labels[locale];
                return (
                  <button
                    key={phase.id}
                    type="button"
                    onClick={() => handleSelectPhaseFromBar(phase.id)}
                    aria-pressed={isActive}
                    data-activity-phase={phase.id}
                    className={`vm-living-phase-btn ${isActive ? "vm-living-phase-btn-active" : ""}`}
                    data-phase-accent={phase.id}
                  >
                    <span className="vm-living-step">{phase.stepCode}</span>
                    <span>{copy.title}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleActivityAutoCycle}
              aria-pressed={activityState.autoCycle}
              className={`vm-living-auto-btn ${activityState.autoCycle ? "vm-living-auto-btn-on" : ""}`}
              data-testid="btn-living-autocycle"
            >
              <RefreshCw size={10} />
              <span>{activityState.autoCycle ? t.livingAutoOn : t.livingAutoOff}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
