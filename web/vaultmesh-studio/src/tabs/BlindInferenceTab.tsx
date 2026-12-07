import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { Lock, ShieldCheck, ShieldAlert } from "lucide-react";
import SigmoidChart from "../components/SigmoidChart";
import {
  evaluateBlindInference,
  getDefaultFeatures,
  SUPPORTED_RING_DEGREES
} from "../engine/fheEngine";
import type { BlindModelDomain, FheScheme, RingDegree } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface BlindInferenceTabProps {
  t: TranslationPack;
}

export default function BlindInferenceTab({ t }: BlindInferenceTabProps) {
  const [domain, setDomain] = useState<BlindModelDomain>("CreditScoring");
  const [scheme, setScheme] = useState<FheScheme>("CKKS");
  const [ringDegreeN, setRingDegreeN] = useState<RingDegree>(16384);
  const [features, setFeatures] = useState<[number, number, number, number, number]>(
    getDefaultFeatures("CreditScoring")
  );
  const [ensembleLayers, setEnsembleLayers] = useState<number>(3);
  const [enableBootstrapping, setEnableBootstrapping] = useState<boolean>(true);
  const [scaleBits, setScaleBits] = useState<number>(40);

  const handleDomainSwitch = (nextDomain: BlindModelDomain) => {
    startTransition(() => {
      setDomain(nextDomain);
      setFeatures(getDefaultFeatures(nextDomain));
    });
  };

  const updateFeature = (idx: number, val: number) => {
    setFeatures((prev) => {
      const next = [...prev] as [number, number, number, number, number];
      next[idx] = val;
      return next;
    });
  };

  const deferredDomain = useDeferredValue(domain);
  const deferredScheme = useDeferredValue(scheme);
  const deferredRingDegreeN = useDeferredValue(ringDegreeN);
  const deferredFeatures = useDeferredValue(features);
  const deferredEnsembleLayers = useDeferredValue(ensembleLayers);
  const deferredEnableBootstrapping = useDeferredValue(enableBootstrapping);
  const deferredScaleBits = useDeferredValue(scaleBits);

  const result = useMemo(
    () =>
      evaluateBlindInference({
        domain: deferredDomain,
        scheme: deferredScheme,
        ringDegreeN: deferredRingDegreeN,
        features: deferredFeatures,
        ensembleLayers: deferredEnsembleLayers,
        enableBootstrapping: deferredEnableBootstrapping,
        scaleBits: deferredScaleBits
      }),
    [
      deferredDomain,
      deferredScheme,
      deferredRingDegreeN,
      deferredFeatures,
      deferredEnsembleLayers,
      deferredEnableBootstrapping,
      deferredScaleBits
    ]
  );

  const featureLabels = domain === "CreditScoring" ? t.creditFeatures : t.medicalFeatures;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Top KPI Summary */}
      <div className="vm-kpi-grid">
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.exactSigmoidLabel}</span>
          <span className="vm-kpi-value text-cyan">
            {(result.exactSigmoidProbability * 100).toFixed(2)}%
          </span>
          <span className="vm-kpi-meta">logit z = {result.linearLogitPlaintext.toFixed(3)}</span>
        </div>
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.encryptedPolyLabel}</span>
          <span className={`vm-kpi-value ${result.decryptionValid ? "text-emerald" : "text-crimson"}`}>
            {(result.encryptedPolyProbability * 100).toFixed(2)}%
          </span>
          <span className="vm-kpi-meta">
            {t.approxErrLabel}: {(result.approximationError * 100).toFixed(2)}%
          </span>
        </div>
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.decisionLabel}</span>
          <span
            className={`vm-kpi-value ${result.decryptionValid ? "text-amethyst" : "text-crimson"}`}
            style={{ fontSize: "0.92rem" }}
          >
            {result.decisionClass}
          </span>
          <span className="vm-kpi-meta">
            {t.noiseErrLabel}: {result.noiseInducedError.toExponential(2)}
          </span>
        </div>
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.totalLatencyLabel}</span>
          <span className="vm-kpi-value">{result.totalLatencyMs.toFixed(1)} ms</span>
          <span className="vm-kpi-meta">
            eval {result.latency.homomorphicEvalMs}ms · boot {result.latency.bootstrappingMs}ms
          </span>
        </div>
      </div>

      {/* Main Split: Encrypted Client Input Panel + Blind Compute Output */}
      <div className="vm-grid-1-2">
        <div className="vm-card">
          <div className="vm-card-header">
            <div>
              <h2 className="vm-card-title">{t.blindTitle}</h2>
              <p className="vm-card-sub">{t.blindSub}</p>
            </div>
          </div>

          <div className="vm-seg-group">
            <button
              type="button"
              onClick={() => handleDomainSwitch("CreditScoring")}
              className={`vm-seg-btn ${domain === "CreditScoring" ? "vm-seg-btn-active" : ""}`}
            >
              {t.domainCredit}
            </button>
            <button
              type="button"
              onClick={() => handleDomainSwitch("MedicalTriage")}
              className={`vm-seg-btn ${domain === "MedicalTriage" ? "vm-seg-btn-active" : ""}`}
            >
              {t.domainMedical}
            </button>
          </div>

          <div className="vm-grid-1-1" style={{ gap: 10 }}>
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
                <span>Ring N</span>
                <span className="vm-control-val">{ringDegreeN}</span>
              </div>
              <div className="vm-seg-group">
                {SUPPORTED_RING_DEGREES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRingDegreeN(n)}
                    className={`vm-seg-btn ${ringDegreeN === n ? "vm-seg-btn-active" : ""}`}
                  >
                    {n / 1024}K
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5 Client Private Feature Sliders */}
          {featureLabels.map((label, idx) => (
            <div key={label} className="vm-control-group">
              <div className="vm-control-row">
                <span>{label}</span>
                <span className="vm-control-val">{features[idx].toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={features[idx]}
                onChange={(e) => updateFeature(idx, Number(e.target.value))}
                className="vm-range"
                aria-label={label}
              />
            </div>
          ))}

          <div className="vm-control-group">
            <div className="vm-control-row">
              <span>{t.ensembleLayersLabel}</span>
              <span className="vm-control-val">{ensembleLayers} passes (depth {ensembleLayers * 4})</span>
            </div>
            <input
              type="range"
              min={1}
              max={6}
              step={1}
              value={ensembleLayers}
              onChange={(e) => setEnsembleLayers(Number(e.target.value))}
              className="vm-range"
              aria-label={t.ensembleLayersLabel}
            />
          </div>

          <div className="vm-control-group">
            <div className="vm-control-row">
              <span>{t.scaleBitsLabel}</span>
              <span className="vm-control-val">{scaleBits} bits</span>
            </div>
            <input
              type="range"
              min={28}
              max={50}
              step={2}
              value={scaleBits}
              onChange={(e) => setScaleBits(Number(e.target.value))}
              className="vm-range"
              aria-label={t.scaleBitsLabel}
            />
          </div>

          <div className="vm-toggle-row">
            <span>{t.enableBootstrapInference}</span>
            <button
              type="button"
              role="switch"
              aria-checked={enableBootstrapping}
              aria-label={t.enableBootstrapInference}
              onClick={() => setEnableBootstrapping((b) => !b)}
              className={`vm-switch ${enableBootstrapping ? "vm-switch-on" : ""}`}
            >
              <span className="vm-switch-knob" />
            </button>
          </div>
        </div>

        {/* Right Side: Blind Wire Proof + Sigmoid Chart + Layer Trace */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div className="vm-card">
            <div className="vm-wire-box">
              <div className="vm-card-header" style={{ alignItems: "center" }}>
                <span className="vm-card-title text-emerald">
                  <Lock size={13} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  {t.serverBlindGuarantee}
                </span>
                <span className={`vm-pill ${result.decryptionValid ? "vm-pill-emerald" : "vm-pill-crimson"}`}>
                  {result.decryptionValid ? (
                    <>
                      <ShieldCheck size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
                      {t.serverPlaintextFlag}: FALSE
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
                      NOISE OVERFLOW CORRUPTED
                    </>
                  )}
                </span>
              </div>
              <div className="vm-wire-line">
                {t.commitmentDigest}: <strong>{result.ciphertextCommitmentSha256}</strong>
              </div>
              <div className="vm-wire-line">
                {t.wirePayload}: <strong>{result.encryptedPayloadPreview}</strong>
              </div>
            </div>

            <div>
              <h3 className="vm-card-title">{t.sigmoidChartTitle}</h3>
              <p className="vm-card-sub" style={{ marginBottom: 10 }}>
                {t.sigmoidChartSub}
              </p>
              <SigmoidChart
                points={result.sigmoidCurve}
                activeLogit={result.linearLogitPlaintext}
                encryptedProb={result.encryptedPolyProbability}
                decryptionValid={result.decryptionValid}
                t={t}
              />
            </div>
          </div>

          <div className="vm-card">
            <div className="vm-card-header">
              <h3 className="vm-card-title">{t.circuitTraceTitle}</h3>
              <span className="vm-pill vm-pill-amethyst">
                BOOTSTRAPS: {result.bootstrapCount} · FINAL BUDGET: {result.finalNoiseBudgetBits.toFixed(1)}b
              </span>
            </div>
            <div className="vm-table-wrap">
              <table className="vm-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Stage</th>
                    <th>Homomorphic Op</th>
                    <th>Depth</th>
                    <th>Budget</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {result.circuitTrace.map((layer) => (
                    <tr key={layer.layerIndex}>
                      <td>{layer.layerIndex}</td>
                      <td className={layer.bootstrapped ? "text-cyan" : layer.overflowed ? "text-crimson" : ""}>
                        {layer.name}
                      </td>
                      <td>{layer.operation}</td>
                      <td>L{layer.depthAfter}</td>
                      <td className={layer.overflowed ? "text-crimson" : "text-emerald"}>
                        {layer.remainingBudgetBits.toFixed(1)}b
                      </td>
                      <td>{layer.latencyMs.toFixed(2)} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
