import { lazy, startTransition, Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Flame,
  Globe,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal
} from "lucide-react";
import { analyzeNoiseBudget, SUPPORTED_RING_DEGREES } from "./engine/fheEngine";
import type { AluGateId, CameraPreset, FheScheme, Locale, RingDegree } from "./engine/types";
import {
  createInitialFheActivityState,
  getFheActivityPhase,
  selectFheActivityPhase,
  toggleFheAutoCycle,
  type FheActivityDirectorState,
  type FheActivityPhaseId
} from "./engines/fheActivityDirector";
import type { ChamberAtmospherePreset } from "./graphics/proceduralPmrem";
import type { FheReactorPickAction } from "./graphics/fheReactorScene";
import { TRANSLATIONS } from "./i18n/translations";
import { resolveStudioShortcut } from "./utils/studioMotion";
import type { WorkbenchSectionId } from "./workbench/DeepWorkbenchSuite";

const NoiseTower3D = lazy(() => import("./components/NoiseTower3D"));
const loadDeepWorkbenchSuite = () => import("./workbench/DeepWorkbenchSuite");
const DeepWorkbenchSuite = lazy(loadDeepWorkbenchSuite);
const loadProjectDocsDrawer = () => import("./components/ProjectDocsDrawer");
const ProjectDocsDrawer = lazy(loadProjectDocsDrawer);

const WORKBENCH_SECTIONS: readonly WorkbenchSectionId[] = ["noise", "blind", "bench", "security"];

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [scheme, setScheme] = useState<FheScheme>("CKKS");
  const [ringDegreeN, setRingDegreeN] = useState<RingDegree>(16384);
  const [targetDepth, setTargetDepth] = useState<number>(11);
  const [scaleBits, setScaleBits] = useState<number>(40);
  const [enableBootstrapping, setEnableBootstrapping] = useState<boolean>(true);
  const [toyPlainA, setToyPlainA] = useState<number>(5);
  const [toyPlainB, setToyPlainB] = useState<number>(3);
  const [extraAdds, setExtraAdds] = useState<number>(0);
  const [bootstrapPulse, setBootstrapPulse] = useState<number>(0);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("HERO");
  const [atmosphere, setAtmosphere] = useState<ChamberAtmospherePreset>("amethyst-lab");
  const [cutawayEnabled, setCutawayEnabled] = useState<boolean>(false);
  const [activeGate, setActiveGate] = useState<AluGateId>("CORE");
  const [activityState, setActivityState] = useState<FheActivityDirectorState>(() =>
    createInitialFheActivityState("blind-encrypt", true)
  );

  const [activeSection, setActiveSection] = useState<WorkbenchSectionId>("noise");
  const [workbenchReady, setWorkbenchReady] = useState<boolean>(false);
  const [simPaused, setSimPaused] = useState<boolean>(false);
  const [cameraResetSeq, setCameraResetSeq] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);

  // Rule 5 & Wave 14 Anti-Lag: Defer below-the-fold workbench-deep chunk with startTransition
  // and 280ms post-scroll settle so active wheel bursts never collide with chunk mounting
  useEffect(() => {
    if (workbenchReady) return;
    let timerId: number | null = null;
    let settleTimerId: number | null = null;
    let scrollingUntilMs = 0;

    const mountDeferred = () => {
      startTransition(() => {
        setWorkbenchReady(true);
      });
    };

    const scheduleAfterSettle = () => {
      scrollingUntilMs = performance.now() + 280;
      if (settleTimerId !== null) window.clearTimeout(settleTimerId);
      settleTimerId = window.setTimeout(() => {
        settleTimerId = null;
        void loadDeepWorkbenchSuite();
        mountDeferred();
      }, 280);
    };

    window.addEventListener("scroll", scheduleAfterSettle, { passive: true });
    window.addEventListener("wheel", scheduleAfterSettle, { passive: true });

    const rafId = window.requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        timerId = null;
        void loadDeepWorkbenchSuite();
        const remain = scrollingUntilMs - performance.now();
        if (remain > 0) {
          if (settleTimerId !== null) window.clearTimeout(settleTimerId);
          settleTimerId = window.setTimeout(() => {
            settleTimerId = null;
            mountDeferred();
          }, Math.ceil(remain));
        } else {
          mountDeferred();
        }
      }, 320);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      if (settleTimerId !== null) window.clearTimeout(settleTimerId);
      window.removeEventListener("scroll", scheduleAfterSettle);
      window.removeEventListener("wheel", scheduleAfterSettle);
    };
  }, [workbenchReady]);

  useEffect(() => {
    if (docsOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const action = resolveStudioShortcut(ev, WORKBENCH_SECTIONS.length);
      if (!action) return;
      if (action.type === "tab") {
        setWorkbenchReady(true);
        setActiveSection(WORKBENCH_SECTIONS[action.index]);
      } else if (action.type === "togglePlay") {
        ev.preventDefault();
        setSimPaused((prev) => !prev);
      } else if (action.type === "resetCamera") {
        setCameraPreset("HERO");
        setCameraResetSeq((n) => n + 1);
      } else if (action.type === "toggleLocale") {
        setLocale((prev) => (prev === "en" ? "vi" : "en"));
      } else if (action.type === "toggleHelp") {
        ev.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (action.type === "closeHelp") {
        setShowShortcuts(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [docsOpen]);

  const t = TRANSLATIONS[locale];

  // Wave 19G INP Hardening: Defer heavy CKKS/BFV/TFHE noise-budget & toy-ring BigInt math
  // so slider drags and preset clicks paint immediately (<16ms INP).
  const deferredScheme = useDeferredValue(scheme);
  const deferredRingDegreeN = useDeferredValue(ringDegreeN);
  const deferredTargetDepth = useDeferredValue(targetDepth);
  const deferredScaleBits = useDeferredValue(scaleBits);
  const deferredEnableBootstrapping = useDeferredValue(enableBootstrapping);
  const deferredToyPlainA = useDeferredValue(toyPlainA);
  const deferredToyPlainB = useDeferredValue(toyPlainB);

  const noiseResult = useMemo(
    () =>
      analyzeNoiseBudget({
        scheme: deferredScheme,
        ringDegreeN: deferredRingDegreeN,
        targetDepth: deferredTargetDepth,
        scaleBits: deferredScaleBits,
        plaintextModulusT: 65537,
        enableBootstrapping: deferredEnableBootstrapping,
        bootstrapThresholdBits: 44,
        toyPlainA: deferredToyPlainA,
        toyPlainB: deferredToyPlainB
      }),
    [
      deferredScheme,
      deferredRingDegreeN,
      deferredTargetDepth,
      deferredScaleBits,
      deferredEnableBootstrapping,
      deferredToyPlainA,
      deferredToyPlainB
    ]
  );

  const lastPoint = noiseResult.curve[noiseResult.curve.length - 1];
  const liveNoisePercent = Math.min(100, (lastPoint?.noisePercentOfModulus ?? 20) + extraAdds * 1.4);
  const liveRemainingBits = Math.max(0, noiseResult.finalRemainingBudgetBits - extraAdds * 1.0);
  const isOverflowed = !noiseResult.decryptionSucceeded || liveRemainingBits <= 0;

  const statusText = isOverflowed
    ? t.statusOverflow
    : noiseResult.healthStatus === "BOOTSTRAPPED_HEALTHY"
      ? t.statusBootstrapped
      : noiseResult.healthStatus === "CRITICAL_NEAR_Q_HALF"
        ? t.statusCritical
        : t.statusVerifiedSafe;

  const statusClass = isOverflowed
    ? "text-crimson"
    : noiseResult.healthStatus === "CRITICAL_NEAR_Q_HALF"
      ? "text-amber"
      : "text-emerald";

  const handleTriggerBootstrap = () => {
    startTransition(() => {
      setEnableBootstrapping(true);
      setExtraAdds(0);
      setActiveGate("BOOTSTRAP");
      setBootstrapPulse((p) => p + 1);
      setActivityState((prev) => selectFheActivityPhase(prev, "bootstrap-scrub"));
    });
  };

  const handleSelectActivityPhase = (phaseId: FheActivityPhaseId) => {
    const spec = getFheActivityPhase(phaseId);
    startTransition(() => {
      setActivityState((prev) => selectFheActivityPhase(prev, phaseId));
      setActiveGate(spec.recommendedGate);
      if (phaseId === "bootstrap-scrub") {
        setEnableBootstrapping(true);
        setExtraAdds(0);
        setBootstrapPulse((p) => p + 1);
      }
    });
  };

  const handleToggleActivityAutoCycle = () => {
    startTransition(() => {
      setActivityState((prev) => toggleFheAutoCycle(prev));
    });
  };

  const handleStepMult = () => {
    startTransition(() => {
      setActiveGate("MULT");
      setTargetDepth((d) => Math.min(24, d + 1));
    });
  };

  const handleStepAdd = () => {
    startTransition(() => {
      setActiveGate("ADD");
      setExtraAdds((a) => Math.min(12, a + 1));
    });
  };

  const handleOverflowStress = () => {
    startTransition(() => {
      setScheme("CKKS");
      setRingDegreeN(8192);
      setTargetDepth(12);
      setEnableBootstrapping(false);
      setExtraAdds(0);
      setActiveGate("MULT");
      setCutawayEnabled(false);
      setCameraPreset("HERO");
      setCameraResetSeq((n) => n + 1);
      setAtmosphere("copper-forge");
      setWorkbenchReady(true);
      setActiveSection("blind");
    });
  };

  const handleReset = () => {
    startTransition(() => {
      setScheme("CKKS");
      setRingDegreeN(16384);
      setTargetDepth(11);
      setScaleBits(40);
      setEnableBootstrapping(true);
      setExtraAdds(0);
      setToyPlainA(5);
      setToyPlainB(3);
      setAtmosphere("amethyst-lab");
      setCutawayEnabled(false);
      setActiveGate("CORE");
      setCameraPreset("HERO");
      setCameraResetSeq((n) => n + 1);
      setActivityState(createInitialFheActivityState("blind-encrypt", true));
    });
  };

  const handleScenePick = (pick: FheReactorPickAction) => {
    setActiveGate(pick.gateId);
    if (pick.action === "bootstrap") {
      handleTriggerBootstrap();
    } else if (pick.action === "stepMult") {
      handleStepMult();
    } else if (pick.action === "stepAdd") {
      handleStepAdd();
    } else if (pick.action === "toggleCutaway") {
      setCutawayEnabled((c) => !c);
    }
  };

  const handleJumpWorkbench = () => {
    setWorkbenchReady(true);
    setActiveSection((prev) => (prev === "noise" ? "blind" : "noise"));
    window.setTimeout(() => {
      const el = document.getElementById("deep-workbench");
      if (el) {
        el.scrollIntoView({ behavior: "instant", block: "start" });
      }
    }, 60);
  };

  return (
    <div className="vm-shell">
      <header className="vm-header">
        <div className="vm-brand">
          <div className="vm-brand-mark" aria-hidden="true">
            <ShieldCheck size={18} />
          </div>
          <div className="vm-brand-text">
            <div className="vm-brand-row">
              <h1 className="vm-brand-title">{t.brandTitle}</h1>
              <span className="vm-brand-sep" aria-hidden="true">/</span>
              <span className="vm-brand-subtitle">{t.brandSubtitle}</span>
            </div>
          </div>
        </div>

        <div className="vm-header-actions">
          <span className="vm-pill vm-pill-emerald">{t.badgeTwin}</span>
          <span className="vm-pill vm-pill-copper">{t.badgePostQuantum}</span>
          <button
            type="button"
            className="vm-header-btn"
            onClick={handleJumpWorkbench}
            data-testid="btn-jump-workbench"
          >
            <SlidersHorizontal size={12} /> {t.jumpWorkbench}
          </button>
          <button
            type="button"
            className={`vm-header-btn vm-docs-launcher-btn ${docsOpen ? "vm-docs-launcher-active" : ""}`}
            onMouseEnter={() => void loadProjectDocsDrawer()}
            onFocus={() => void loadProjectDocsDrawer()}
            onClick={() => {
              setShowShortcuts(false);
              setDocsOpen(true);
            }}
            aria-haspopup="dialog"
            aria-expanded={docsOpen}
            data-testid="project-docs-launcher"
          >
            <BookOpen size={12} /> {t.docsLauncherBtn}
          </button>
          <button
            type="button"
            className={`vm-shortcut-btn ${showShortcuts ? "vm-shortcut-btn-active" : ""}`}
            aria-expanded={showShortcuts}
            aria-label={t.shortcutsTitle}
            onClick={() => setShowShortcuts((v) => !v)}
            title="?"
          >
            <span className="vm-kbd">?</span> {t.shortcutsBtn}
          </button>
          <button
            type="button"
            className="vm-lang-btn"
            onClick={() => setLocale((prev) => (prev === "en" ? "vi" : "en"))}
            data-testid="lang-toggle"
          >
            <Globe size={13} /> {t.langToggleLabel}
          </button>
        </div>
      </header>

      <main className="vm-main">
        <section className="vm-hero-grid" aria-label="3D Cryo-Modulus Reactor Chamber">
          <div className="vm-hero-viewport-col">
            <Suspense fallback={<div className="vm-stage-skeleton">{t.loadingModule}</div>}>
              <NoiseTower3D
                locale={locale}
                scheme={scheme}
                ringDegreeN={ringDegreeN}
                targetDepth={targetDepth}
                noisePercent={liveNoisePercent}
                remainingBudgetBits={liveRemainingBits}
                effectiveLog2Q={noiseResult.effectiveLog2Q}
                bootstrapCount={noiseResult.bootstrapCount}
                overflowed={isOverflowed}
                bootstrapPulse={bootstrapPulse}
                cameraPreset={cameraPreset}
                onCameraChange={setCameraPreset}
                atmosphere={atmosphere}
                onAtmosphereChange={setAtmosphere}
                cutawayEnabled={cutawayEnabled}
                onToggleCutaway={() => {
                  setCutawayEnabled((prev) => {
                    const next = !prev;
                    if (next) setCameraPreset("NOISE_MACRO");
                    else if (cameraPreset === "NOISE_MACRO") setCameraPreset("HERO");
                    return next;
                  });
                }}
                activeGate={activeGate}
                onScenePick={handleScenePick}
                activityState={activityState}
                onSelectActivityPhase={handleSelectActivityPhase}
                onToggleActivityAutoCycle={handleToggleActivityAutoCycle}
                onSyncActivityState={setActivityState}
                paused={simPaused}
                docsOpen={docsOpen}
                onTogglePause={() => setSimPaused((v) => !v)}
                resetSignal={cameraResetSeq}
                onResetCamera={() => setCameraResetSeq((n) => n + 1)}
                t={t}
              />
            </Suspense>
          </div>

          <aside className="vm-inspector-rail" aria-label={t.inspectorTitle}>
            <div className="vm-inspector-head">
              <h2 className="vm-inspector-title">{t.inspectorTitle}</h2>
              <span className={`vm-pill ${isOverflowed ? "vm-pill-crimson" : "vm-pill-amethyst"}`}>
                {scheme} · {ringDegreeN / 1024}K
              </span>
            </div>

            <div className="vm-rail-kpi-grid">
              <div className="vm-rail-kpi">
                <span className="vm-rail-kpi-label">{t.kpiNoiseBudget}</span>
                <span className={`vm-rail-kpi-val ${statusClass}`}>{liveRemainingBits.toFixed(1)}b</span>
              </div>
              <div className="vm-rail-kpi">
                <span className="vm-rail-kpi-label">{t.kpiMaxSafeDepth}</span>
                <span className="vm-rail-kpi-val text-cyan">L = {noiseResult.maxSafeDepthWithoutBootstrap}</span>
              </div>
              <div className="vm-rail-kpi">
                <span className="vm-rail-kpi-label">{t.kpiBootstraps}</span>
                <span className="vm-rail-kpi-val text-copper">{noiseResult.bootstrapCount}x</span>
              </div>
              <div className="vm-rail-kpi">
                <span className="vm-rail-kpi-label">{t.kpiDecryptionStatus}</span>
                <span className={`vm-rail-kpi-status ${statusClass}`}>{statusText}</span>
              </div>
            </div>

            <div className="vm-control-group">
              <div className="vm-control-row">
                <span>{t.schemeLabel}</span>
                <span className="vm-control-val">{scheme}</span>
              </div>
              <div className="vm-seg-group">
                {(["CKKS", "BFV", "TFHE"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => startTransition(() => setScheme(s))}
                    className={`vm-seg-btn ${scheme === s ? "vm-seg-btn-active" : ""}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="vm-control-group">
              <div className="vm-control-row">
                <span>{t.ringDegreeLabel}</span>
                <span className="vm-control-val">N = {ringDegreeN}</span>
              </div>
              <div className="vm-seg-group">
                {SUPPORTED_RING_DEGREES.map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => startTransition(() => setRingDegreeN(deg))}
                    className={`vm-seg-btn ${ringDegreeN === deg ? "vm-seg-btn-active" : ""}`}
                  >
                    {deg / 1024}K
                  </button>
                ))}
              </div>
            </div>

            <div className="vm-control-group">
              <div className="vm-control-row">
                <span>{t.targetDepthLabel}</span>
                <span className="vm-control-val">L = {targetDepth}</span>
              </div>
              <input
                type="range"
                min={1}
                max={24}
                step={1}
                value={targetDepth}
                onChange={(e) => setTargetDepth(Number(e.target.value))}
                className="vm-range"
                aria-label={t.targetDepthLabel}
              />
            </div>

            <div className="vm-control-group">
              <div className="vm-control-row">
                <span>{t.scaleBitsLabel}</span>
                <span className="vm-control-val">{scaleBits} bits</span>
              </div>
              <input
                type="range"
                min={24}
                max={54}
                step={2}
                value={scaleBits}
                onChange={(e) => setScaleBits(Number(e.target.value))}
                className="vm-range"
                aria-label={t.scaleBitsLabel}
              />
            </div>

            <div className="vm-toggle-row">
              <span>{t.autoBootstrapLabel}</span>
              <button
                type="button"
                role="switch"
                aria-checked={enableBootstrapping}
                aria-label={t.autoBootstrapLabel}
                onClick={() => {
                  const next = !enableBootstrapping;
                  setEnableBootstrapping(next);
                  if (next) setBootstrapPulse((p) => p + 1);
                }}
                className={`vm-switch ${enableBootstrapping ? "vm-switch-on" : ""}`}
              >
                <span className="vm-switch-knob" />
              </button>
            </div>

            <div className="vm-control-group">
              <div className="vm-control-row">
                <span>{t.aluGateLabel}</span>
                <span className="vm-control-val">{activeGate}</span>
              </div>
              <div className="vm-seg-group">
                {(["ADD", "MULT", "RELIN", "BOOTSTRAP"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setActiveGate(g);
                      if (g === "BOOTSTRAP") handleTriggerBootstrap();
                      else if (g === "RELIN") setCutawayEnabled(true);
                    }}
                    className={`vm-seg-btn ${activeGate === g ? "vm-seg-btn-copper" : ""}`}
                  >
                    {g === "BOOTSTRAP" ? "BOOT" : g}
                  </button>
                ))}
              </div>
            </div>

            <div className="vm-rail-actions">
              <button
                type="button"
                className="vm-btn vm-btn-bootstrap"
                onClick={handleTriggerBootstrap}
                data-testid="btn-trigger-bootstrap"
              >
                <RefreshCw size={13} /> {t.btnTriggerBootstrap}
              </button>
              <button type="button" className="vm-btn vm-btn-amethyst" onClick={handleStepMult}>
                <Layers size={13} /> {t.btnStepMult}
              </button>
              <button type="button" className="vm-btn" onClick={handleStepAdd}>
                <Plus size={13} /> {t.btnStepAdd}
              </button>
              <button
                type="button"
                className="vm-btn vm-btn-crimson"
                onClick={handleOverflowStress}
                data-testid="btn-overflow-stress"
              >
                <Flame size={13} /> {t.btnOverflowStress}
              </button>
            </div>

            <button type="button" className="vm-btn vm-btn-reset-full" onClick={handleReset}>
              <RotateCcw size={12} /> {t.btnResetTower}
            </button>
          </aside>
        </section>

        {workbenchReady ? (
          <Suspense fallback={<div className="vm-skeleton">{t.loadingModule}</div>}>
            <DeepWorkbenchSuite
              t={t}
              activeSection={activeSection}
              onSectionChange={setActiveSection}
              noiseResult={noiseResult}
              isOverflowed={isOverflowed}
              toyPlainA={toyPlainA}
              toyPlainB={toyPlainB}
              onChangeToyA={setToyPlainA}
              onChangeToyB={setToyPlainB}
            />
          </Suspense>
        ) : (
          <div id="deep-workbench" className="vm-workbench-placeholder" aria-hidden="true" />
        )}
      </main>

      <footer className="vm-footer">
        <span>{t.footerStack}</span>
        <span>{t.footerRights}</span>
      </footer>

      {showShortcuts && (
        <aside
          className="vm-shortcut-popover vm-scroll-contain"
          role="dialog"
          aria-label={t.shortcutsTitle}
          data-testid="shortcut-legend"
        >
          <div className="vm-shortcut-head">
            <span>{t.shortcutsTitle}</span>
            <button
              type="button"
              className="vm-shortcut-close"
              onClick={() => setShowShortcuts(false)}
              aria-label={t.shortcutClose}
            >
              ESC
            </button>
          </div>
          <ul className="vm-shortcut-list">
            <li>
              <kbd className="vm-kbd">1-4</kbd>
              <span>{t.shortcutTabs}</span>
            </li>
            <li>
              <kbd className="vm-kbd">Space</kbd>
              <span>{t.shortcutPlayPause}</span>
            </li>
            <li>
              <kbd className="vm-kbd">R</kbd>
              <span>{t.shortcutResetCam}</span>
            </li>
            <li>
              <kbd className="vm-kbd">L</kbd>
              <span>{t.shortcutLocale}</span>
            </li>
            <li>
              <kbd className="vm-kbd">?</kbd>
              <span>{t.shortcutLegend}</span>
            </li>
          </ul>
        </aside>
      )}
      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsOpen}
            onClose={() => setDocsOpen(false)}
            locale={locale}
            t={t}
          />
        </Suspense>
      )}
    </div>
  );
}
