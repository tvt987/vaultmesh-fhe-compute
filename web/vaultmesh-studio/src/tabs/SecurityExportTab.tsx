import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { Check, Copy, Download, Shield } from "lucide-react";
import SecurityFrontierChart from "../components/SecurityFrontierChart";
import { estimateLatticeSecurity, SUPPORTED_RING_DEGREES } from "../engine/fheEngine";
import type { FheScheme, RingDegree } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface SecurityExportTabProps {
  t: TranslationPack;
}

type ExportFormat = "SEAL" | "OPENFHE" | "JSON";

export default function SecurityExportTab({ t }: SecurityExportTabProps) {
  const [scheme, setScheme] = useState<FheScheme>("CKKS");
  const [ringDegreeN, setRingDegreeN] = useState<RingDegree>(16384);
  const [log2Q, setLog2Q] = useState<number>(438);
  const [sigma, setSigma] = useState<number>(3.2);
  const [secretDist, setSecretDist] = useState<"TERNARY" | "GAUSSIAN" | "BINARY">("TERNARY");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("OPENFHE");
  const [copied, setCopied] = useState<boolean>(false);

  const deferredScheme = useDeferredValue(scheme);
  const deferredRingDegreeN = useDeferredValue(ringDegreeN);
  const deferredLog2Q = useDeferredValue(log2Q);
  const deferredSigma = useDeferredValue(sigma);
  const deferredSecretDist = useDeferredValue(secretDist);

  const estimate = useMemo(
    () =>
      estimateLatticeSecurity({
        scheme: deferredScheme,
        ringDegreeN: deferredRingDegreeN,
        log2Q: deferredLog2Q,
        errorStdDevSigma: deferredSigma,
        secretDistribution: deferredSecretDist,
        scaleBits: 40,
        plaintextModulusT: 65537
      }),
    [deferredScheme, deferredRingDegreeN, deferredLog2Q, deferredSigma, deferredSecretDist]
  );

  const activeSnippet = useMemo(() => {
    if (exportFormat === "SEAL") return estimate.microsoftSealCpp;
    if (exportFormat === "OPENFHE") return estimate.openFheCpp;
    return JSON.stringify(
      {
        generator: "VaultMesh FHE Compute v3.0",
        scheme: estimate.scheme,
        ringDegreeN: estimate.ringDegreeN,
        log2Q: estimate.log2Q,
        classicalSecurityBits: estimate.classicalSecurityBits,
        quantumSecurityBits: estimate.quantumSecurityBits,
        bkzBlockSizeBeta: estimate.bkzBlockSizeBeta,
        hermiteRootFactorDelta: estimate.hermiteRootFactorDelta,
        securityLevelLabel: estimate.securityLevelLabel,
        isPostQuantumSafe: estimate.isPostQuantumSafe,
        ciphertextExpansionRatio: estimate.ciphertextExpansionRatio,
        relinearizationKeyMb: estimate.relinearizationKeyMb
      },
      null,
      2
    );
  }, [exportFormat, estimate]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const ext = exportFormat === "JSON" ? "json" : "cpp";
    const filename = `vaultmesh-${scheme.toLowerCase()}-n${ringDegreeN}-${exportFormat.toLowerCase()}.${ext}`;
    const blob = new Blob([activeSnippet], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="vm-grid-1-2">
        {/* Left Controls */}
        <div className="vm-card">
          <div className="vm-card-header">
            <div>
              <h2 className="vm-card-title">{t.secTitle}</h2>
              <p className="vm-card-sub">{t.secSub}</p>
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
                  onClick={() => setScheme(s)}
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
              {SUPPORTED_RING_DEGREES.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    startTransition(() => {
                      setRingDegreeN(n);
                      const rec = n === 4096 ? 109 : n === 8192 ? 218 : n === 16384 ? 438 : 881;
                      setLog2Q(rec);
                    });
                  }}
                  className={`vm-seg-btn ${ringDegreeN === n ? "vm-seg-btn-active" : ""}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="vm-control-group">
            <div className="vm-control-row">
              <span>{t.secModulusLabel}</span>
              <span className="vm-control-val">{log2Q} bits (128b max: {estimate.maxRecommendedLog2Q128}b)</span>
            </div>
            <input
              type="range"
              min={50}
              max={1000}
              step={2}
              value={log2Q}
              onChange={(e) => setLog2Q(Number(e.target.value))}
              className="vm-range"
              aria-label={t.secModulusLabel}
            />
          </div>

          <div className="vm-control-group">
            <div className="vm-control-row">
              <span>{t.secSigmaLabel}</span>
              <span className="vm-control-val">{sigma.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={8.0}
              step={0.2}
              value={sigma}
              onChange={(e) => setSigma(Number(e.target.value))}
              className="vm-range"
              aria-label={t.secSigmaLabel}
            />
          </div>

          <div className="vm-control-group">
            <div className="vm-control-row">
              <span>{t.secDistLabel}</span>
              <span className="vm-control-val">{secretDist}</span>
            </div>
            <div className="vm-seg-group">
              {(["TERNARY", "GAUSSIAN", "BINARY"] as const).map((dist) => (
                <button
                  key={dist}
                  type="button"
                  onClick={() => setSecretDist(dist)}
                  className={`vm-seg-btn ${secretDist === dist ? "vm-seg-btn-active" : ""}`}
                >
                  {dist}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`vm-pill ${estimate.isPostQuantumSafe ? "vm-pill-emerald" : "vm-pill-crimson"}`}
            style={{ textAlign: "center", padding: "9px 12px" }}
          >
            <Shield size={12} style={{ verticalAlign: "middle", marginRight: 6 }} />
            {estimate.securityLevelLabel}
          </div>
        </div>

        {/* Right Telemetry + Frontier Chart + C++ Export */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div className="vm-kpi-grid-3">
            <div className="vm-kpi-card">
              <span className="vm-kpi-label">{t.secClassical}</span>
              <span className={`vm-kpi-value ${estimate.isPostQuantumSafe ? "text-emerald" : "text-crimson"}`}>
                {estimate.classicalSecurityBits.toFixed(1)}b
              </span>
            </div>
            <div className="vm-kpi-card">
              <span className="vm-kpi-label">{t.secQuantum}</span>
              <span className="vm-kpi-value text-cyan">{estimate.quantumSecurityBits.toFixed(1)}b</span>
            </div>
            <div className="vm-kpi-card">
              <span className="vm-kpi-label">{t.secBkzBeta}</span>
              <span className="vm-kpi-value text-amethyst">{estimate.bkzBlockSizeBeta}</span>
            </div>
            <div className="vm-kpi-card">
              <span className="vm-kpi-label">{t.secHermite}</span>
              <span className="vm-kpi-value">{estimate.hermiteRootFactorDelta.toFixed(5)}</span>
            </div>
            <div className="vm-kpi-card">
              <span className="vm-kpi-label">{t.secExpansion}</span>
              <span className="vm-kpi-value">{estimate.ciphertextExpansionRatio}x</span>
            </div>
            <div className="vm-kpi-card">
              <span className="vm-kpi-label">{t.secRelinKey}</span>
              <span className="vm-kpi-value">{estimate.relinearizationKeyMb} MB</span>
            </div>
          </div>

          <div className="vm-card">
            <h3 className="vm-card-title">{t.secFrontierTitle}</h3>
            <SecurityFrontierChart
              frontier={estimate.frontierTable}
              activeRingN={ringDegreeN}
              activeLog2Q={log2Q}
              isSafe={estimate.isPostQuantumSafe}
              t={t}
            />
          </div>

          <div className="vm-card">
            <div className="vm-card-header">
              <div className="vm-seg-group" style={{ width: 420, maxWidth: "100%" }}>
                <button
                  type="button"
                  onClick={() => setExportFormat("OPENFHE")}
                  className={`vm-seg-btn ${exportFormat === "OPENFHE" ? "vm-seg-btn-active" : ""}`}
                >
                  {t.exportOpenFheTab}
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("SEAL")}
                  className={`vm-seg-btn ${exportFormat === "SEAL" ? "vm-seg-btn-active" : ""}`}
                >
                  {t.exportSealTab}
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat("JSON")}
                  className={`vm-seg-btn ${exportFormat === "JSON" ? "vm-seg-btn-active" : ""}`}
                >
                  {t.exportJsonTab}
                </button>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="vm-btn" onClick={handleCopy}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? t.btnCopied : t.btnCopyCode}
                </button>
                <button type="button" className="vm-btn vm-btn-amethyst" onClick={handleDownload}>
                  <Download size={13} /> {t.btnDownloadExport}
                </button>
              </div>
            </div>

            <pre className="vm-mono-block">{activeSnippet}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
