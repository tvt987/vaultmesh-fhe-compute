import { lazy, Suspense, useEffect, useState } from "react";
import { Globe, ShieldCheck } from "lucide-react";
import type { Locale } from "./engine/types";
import { TRANSLATIONS } from "./i18n/translations";
import { resolveStudioShortcut } from "./utils/studioMotion";

const NoiseTowerTab = lazy(() => import("./tabs/NoiseTowerTab"));
const BlindInferenceTab = lazy(() => import("./tabs/BlindInferenceTab"));
const SchemeBenchTab = lazy(() => import("./tabs/SchemeBenchTab"));
const SecurityExportTab = lazy(() => import("./tabs/SecurityExportTab"));

type WorkbenchTabId = "noise" | "blind" | "bench" | "security";
const WORKBENCH_TABS: WorkbenchTabId[] = ["noise", "blind", "bench", "security"];

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<WorkbenchTabId>("noise");
  const [simPaused, setSimPaused] = useState<boolean>(false);
  const [cameraResetSeq, setCameraResetSeq] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  // Wave 9 VIP Pro Studio Keyboard Shortcuts (1-4 tabs, Space play/pause, R reset camera, L EN/VI, ? legend)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const action = resolveStudioShortcut(ev, WORKBENCH_TABS.length);
      if (!action) return;
      if (action.type === "tab") {
        setActiveTab(WORKBENCH_TABS[action.index]);
      } else if (action.type === "togglePlay") {
        ev.preventDefault();
        setSimPaused((prev) => !prev);
      } else if (action.type === "resetCamera") {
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
  }, []);

  const t = TRANSLATIONS[locale];

  const tabs: { id: WorkbenchTabId; label: string }[] = [
    { id: "noise", label: t.tab01 },
    { id: "blind", label: t.tab02 },
    { id: "bench", label: t.tab03 },
    { id: "security", label: t.tab04 }
  ];

  return (
    <div className="vm-shell">
      <header className="vm-header">
        <div className="vm-brand">
          <div className="vm-brand-mark" aria-hidden="true">
            <ShieldCheck size={22} />
          </div>
          <div className="vm-brand-text">
            <div className="vm-brand-row">
              <h1 className="vm-brand-title">{t.brandTitle}</h1>
              <span className="vm-pill vm-pill-amethyst">{t.badgeVersion}</span>
            </div>
            <p className="vm-brand-subtitle">{t.brandSubtitle}</p>
          </div>
        </div>

        <div className="vm-header-actions">
          <span className="vm-pill vm-pill-emerald">{t.badgeZeroPlaintext}</span>
          <span className="vm-pill vm-pill-cyan">{t.badgePostQuantum}</span>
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
            <Globe size={14} /> {t.langToggleLabel}
          </button>
        </div>
      </header>

      <nav className="vm-tabs" role="tablist" aria-label="VaultMesh FHE Workbench">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            data-tab-id={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`vm-tab ${activeTab === tab.id ? "vm-tab-active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main style={{ minWidth: 0 }}>
        <Suspense fallback={<div className="vm-skeleton">{t.loadingModule}</div>}>
          {activeTab === "noise" && (
            <NoiseTowerTab
              t={t}
              paused={simPaused}
              onTogglePause={() => setSimPaused((v) => !v)}
              cameraResetSeq={cameraResetSeq}
              onResetCamera={() => setCameraResetSeq((n) => n + 1)}
            />
          )}
          {activeTab === "blind" && <BlindInferenceTab t={t} />}
          {activeTab === "bench" && <SchemeBenchTab t={t} />}
          {activeTab === "security" && <SecurityExportTab t={t} />}
        </Suspense>
      </main>

      <footer className="vm-footer">
        <span>{t.footerStack}</span>
        <span>{t.footerRights}</span>
      </footer>

      {showShortcuts && (
        <aside
          className="vm-shortcut-popover"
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
    </div>
  );
}
