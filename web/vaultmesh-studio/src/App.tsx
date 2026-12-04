import { lazy, Suspense, useState } from "react";
import { Globe, ShieldCheck } from "lucide-react";
import type { Locale } from "./engine/types";
import { TRANSLATIONS } from "./i18n/translations";

const NoiseTowerTab = lazy(() => import("./tabs/NoiseTowerTab"));
const BlindInferenceTab = lazy(() => import("./tabs/BlindInferenceTab"));
const SchemeBenchTab = lazy(() => import("./tabs/SchemeBenchTab"));
const SecurityExportTab = lazy(() => import("./tabs/SecurityExportTab"));

type WorkbenchTabId = "noise" | "blind" | "bench" | "security";

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<WorkbenchTabId>("noise");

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
          {activeTab === "noise" && <NoiseTowerTab t={t} />}
          {activeTab === "blind" && <BlindInferenceTab t={t} />}
          {activeTab === "bench" && <SchemeBenchTab t={t} />}
          {activeTab === "security" && <SecurityExportTab t={t} />}
        </Suspense>
      </main>

      <footer className="vm-footer">
        <span>{t.footerStack}</span>
        <span>{t.footerRights}</span>
      </footer>
    </div>
  );
}
