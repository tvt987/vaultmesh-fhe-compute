import { useState } from "react";
import { Cpu, Printer } from "lucide-react";
import NoiseGrowthChart from "../components/NoiseGrowthChart";
import BlindInferenceTab from "../tabs/BlindInferenceTab";
import SchemeBenchTab from "../tabs/SchemeBenchTab";
import SecurityExportTab from "../tabs/SecurityExportTab";
import type { NoiseBudgetResponse } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

export type WorkbenchSectionId = "noise" | "blind" | "bench" | "security";

interface DeepWorkbenchSuiteProps {
  t: TranslationPack;
  activeSection: WorkbenchSectionId;
  onSectionChange: (section: WorkbenchSectionId) => void;
  noiseResult: NoiseBudgetResponse;
  isOverflowed: boolean;
  toyPlainA: number;
  toyPlainB: number;
  onChangeToyA: (v: number) => void;
  onChangeToyB: (v: number) => void;
}

export default function DeepWorkbenchSuite({
  t,
  activeSection,
  onSectionChange,
  noiseResult,
  isOverflowed,
  toyPlainA,
  toyPlainB,
  onChangeToyA,
  onChangeToyB
}: DeepWorkbenchSuiteProps) {
  const [printReady, setPrintReady] = useState(false);

  const handleExportPdf = () => {
    setPrintReady(true);
    window.setTimeout(() => {
      if (typeof window !== "undefined" && typeof window.print === "function") {
        window.print();
      }
      setPrintReady(false);
    }, 80);
  };

  const sections: ReadonlyArray<{ id: WorkbenchSectionId; label: string }> = [
    { id: "noise", label: t.workbenchSectionNoise },
    { id: "blind", label: t.workbenchSectionBlind },
    { id: "bench", label: t.workbenchSectionBench },
    { id: "security", label: t.workbenchSectionSecurity }
  ];

  return (
    <section
      id="deep-workbench"
      className="vm-workbench-suite"
      aria-label="Cryptographic Engineering Workbench"
      data-testid="deep-workbench"
    >
      <div className="vm-workbench-nav-bar">
        <div className="vm-workbench-tabs" role="tablist" aria-label="Deep FHE Modules">
          {sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={activeSection === sec.id}
              data-workbench-tab={sec.id}
              onClick={() => onSectionChange(sec.id)}
              className={`vm-wb-tab ${activeSection === sec.id ? "vm-wb-tab-active" : ""}`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="vm-btn vm-btn-copper"
          onClick={handleExportPdf}
          data-testid="btn-export-a4-pdf"
        >
          <Printer size={13} /> {printReady ? "..." : t.btnExportPdf}
        </button>
      </div>

      {activeSection === "noise" && (
        <div className="vm-grid-2-1">
          <div className="vm-card">
            <div className="vm-card-header">
              <div>
                <h2 className="vm-card-title">{t.noiseChartTitle}</h2>
                <p className="vm-card-sub">{t.noiseChartSub}</p>
              </div>
              <span className={`vm-pill ${isOverflowed ? "vm-pill-crimson" : "vm-pill-emerald"}`}>
                {noiseResult.curve.length} STEPS · Q = 2^{noiseResult.effectiveLog2Q.toFixed(0)}
              </span>
            </div>
            <NoiseGrowthChart curve={noiseResult.curve} thresholdBits={44} t={t} />
          </div>

          <div className="vm-card">
            <div className="vm-card-header">
              <div>
                <h3 className="vm-card-title">
                  <Cpu size={13} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  {t.toyProofTitle}
                </h3>
                <p className="vm-card-sub">{t.toyProofSub}</p>
              </div>
            </div>

            <div className="vm-grid-1-1" style={{ gap: 10 }}>
              <div className="vm-control-group">
                <div className="vm-control-row">
                  <span>{t.toyPlainA}</span>
                  <span className="vm-control-val">{toyPlainA}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={16}
                  value={toyPlainA}
                  onChange={(e) => onChangeToyA(Number(e.target.value))}
                  className="vm-range"
                  aria-label={t.toyPlainA}
                />
              </div>
              <div className="vm-control-group">
                <div className="vm-control-row">
                  <span>{t.toyPlainB}</span>
                  <span className="vm-control-val">{toyPlainB}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={16}
                  value={toyPlainB}
                  onChange={(e) => onChangeToyB(Number(e.target.value))}
                  className="vm-range"
                  aria-label={t.toyPlainB}
                />
              </div>
            </div>

            <div className="vm-proof-grid">
              <div className="vm-proof-box">
                <span className="vm-proof-label">{t.toyAddCheck}</span>
                <span className="vm-proof-eq text-emerald">
                  {noiseResult.toyProof.decryptedSum} == {noiseResult.toyProof.expectedSum}
                </span>
                <span className="vm-proof-label text-emerald">{t.toyPass}</span>
              </div>
              <div className="vm-proof-box">
                <span className="vm-proof-label">{t.toyMulCheck}</span>
                <span className="vm-proof-eq text-cyan">
                  {noiseResult.toyProof.decryptedProduct} == {noiseResult.toyProof.expectedProduct}
                </span>
                <span className="vm-proof-label text-emerald">{t.toyPass}</span>
              </div>
              <div className="vm-proof-box">
                <span className="vm-proof-label">{t.toyOverflowAt}</span>
                <span className="vm-proof-eq text-crimson">
                  L = {noiseResult.toyProof.overflowAtMultiplicationDepth}
                </span>
                <span className="vm-proof-label text-crimson">
                  {noiseResult.toyProof.overflowNoiseRatioToHalfQ.toFixed(2)}x Q/2t
                </span>
              </div>
            </div>

            <div className="vm-table-wrap">
              <table className="vm-table vm-table-compact">
                <thead>
                  <tr>
                    <th>Depth</th>
                    <th>Expected</th>
                    <th>Decrypted</th>
                    <th>Max Noise</th>
                    <th>Budget</th>
                    <th>Ratio Q/2t</th>
                  </tr>
                </thead>
                <tbody>
                  {noiseResult.toyProof.depthTrace.map((row) => (
                    <tr key={row.mulDepth}>
                      <td>L{row.mulDepth}</td>
                      <td>{row.expectedModT}</td>
                      <td className={row.exactMatch ? "text-emerald" : "text-crimson"}>
                        {row.decryptedModT}
                      </td>
                      <td>{row.maxAbsNoise.toLocaleString()}</td>
                      <td>{row.noiseBudgetBits.toFixed(2)}b</td>
                      <td className={row.ratioToHalfQ >= 1 ? "text-crimson" : "text-cyan"}>
                        {row.ratioToHalfQ.toFixed(4)}x
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSection === "blind" && <BlindInferenceTab t={t} />}
      {activeSection === "bench" && <SchemeBenchTab t={t} />}
      {activeSection === "security" && <SecurityExportTab t={t} />}
    </section>
  );
}
