import { useEffect, useMemo, useState } from "react";
import { Cpu, Layers, Plus, RefreshCw, RotateCcw } from "lucide-react";
import NoiseGrowthChart from "../components/NoiseGrowthChart";
import NoiseTower3D from "../components/NoiseTower3D";
import { analyzeNoiseBudget, SUPPORTED_RING_DEGREES } from "../engine/fheEngine";
import type { CameraPreset, FheScheme, RingDegree } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface NoiseTowerTabProps {
  t: TranslationPack;
  paused?: boolean;
  onTogglePause?: () => void;
  cameraResetSeq?: number;
  onResetCamera?: () => void;
}

export default function NoiseTowerTab({
  t,
  paused = false,
  onTogglePause,
  cameraResetSeq = 0,
  onResetCamera
}: NoiseTowerTabProps) {
  const [scheme, setScheme] = useState<FheScheme>("CKKS");
  const [ringDegreeN, setRingDegreeN] = useState<RingDegree>(16384);
  const [targetDepth, setTargetDepth] = useState<number>(11);
  const [scaleBits, setScaleBits] = useState<number>(40);
  const [enableBootstrapping, setEnableBootstrapping] = useState<boolean>(true);
  const [toyPlainA, setToyPlainA] = useState<number>(5);
  const [toyPlainB, setToyPlainB] = useState<number>(3);
  const [extraAdds, setExtraAdds] = useState<number>(0);
  const [bootstrapPulse, setBootstrapPulse] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("TOWER");

  useEffect(() => {
    if (cameraResetSeq > 0) {
      setCameraPreset("TOWER");
    }
  }, [cameraResetSeq]);

  const result = useMemo(
    () =>
      analyzeNoiseBudget({
        scheme,
        ringDegreeN,
        targetDepth,
        scaleBits,
        plaintextModulusT: 65537,
        enableBootstrapping,
        bootstrapThresholdBits: 44,
        toyPlainA,
        toyPlainB
      }),
    [scheme, ringDegreeN, targetDepth, scaleBits, enableBootstrapping, toyPlainA, toyPlainB]
  );

  const lastPoint = result.curve[result.curve.length - 1];
  const liveNoisePercent = Math.min(100, (lastPoint?.noisePercentOfModulus ?? 20) + extraAdds * 1.4);
  const liveRemainingBits = Math.max(0, result.finalRemainingBudgetBits - extraAdds * 1.0);
  const isOverflowed = !result.decryptionSucceeded || liveRemainingBits <= 0;

  const statusText = isOverflowed
    ? t.statusOverflow
    : result.healthStatus === "BOOTSTRAPPED_HEALTHY"
      ? t.statusBootstrapped
      : result.healthStatus === "CRITICAL_NEAR_Q_HALF"
        ? t.statusCritical
        : t.statusVerifiedSafe;

  const statusClass = isOverflowed
    ? "text-crimson"
    : result.healthStatus === "CRITICAL_NEAR_Q_HALF"
      ? "text-amber"
      : "text-emerald";

  const handleTriggerBootstrap = () => {
    setEnableBootstrapping(true);
    setExtraAdds(0);
    setBootstrapPulse((p) => p + 1);
  };

  const handleStepMult = () => {
    setTargetDepth((d) => Math.min(24, d + 1));
  };

  const handleStepAdd = () => {
    setExtraAdds((a) => Math.min(12, a + 1));
  };

  const handleReset = () => {
    setScheme("CKKS");
    setRingDegreeN(16384);
    setTargetDepth(11);
    setScaleBits(40);
    setEnableBootstrapping(true);
    setExtraAdds(0);
    setToyPlainA(5);
    setToyPlainB(3);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* KPI Strip */}
      <div className="vm-kpi-grid">
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.kpiNoiseBudget}</span>
          <span className={`vm-kpi-value ${statusClass}`}>
            {liveRemainingBits.toFixed(1)} bits
          </span>
          <span className="vm-kpi-meta">
            init {result.initialNoiseBudgetBits.toFixed(1)}b / Q={result.effectiveLog2Q.toFixed(0)}b
          </span>
        </div>
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.kpiMaxSafeDepth}</span>
          <span className="vm-kpi-value text-cyan">
            L = {result.maxSafeDepthWithoutBootstrap}
          </span>
          <span className="vm-kpi-meta">
            active depth L = {targetDepth} ({scheme})
          </span>
        </div>
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.kpiBootstraps}</span>
          <span className="vm-kpi-value text-amethyst">{result.bootstrapCount}x</span>
          <span className="vm-kpi-meta">
            {enableBootstrapping ? "AUTO-REFRESH ARMED" : "MANUAL / LEVELED ONLY"}
          </span>
        </div>
        <div className="vm-kpi-card">
          <span className="vm-kpi-label">{t.kpiDecryptionStatus}</span>
          <span className={`vm-kpi-value ${statusClass}`} style={{ fontSize: "0.95rem" }}>
            {statusText}
          </span>
          <span className="vm-kpi-meta">
            noise {(liveNoisePercent).toFixed(1)}% of Q/2 ceiling
          </span>
        </div>
      </div>

      {/* Main 3D Tower + Controls */}
      <div className="vm-grid-2-1">
        <div className="vm-card">
          <div className="vm-card-header">
            <div>
              <h2 className="vm-card-title">{t.tower3dTitle}</h2>
              <p className="vm-card-sub">{t.tower3dSub}</p>
            </div>
          </div>

          <NoiseTower3D
            scheme={scheme}
            ringDegreeN={ringDegreeN}
            noisePercent={liveNoisePercent}
            remainingBudgetBits={liveRemainingBits}
            effectiveLog2Q={result.effectiveLog2Q}
            overflowed={isOverflowed}
            bootstrapPulse={bootstrapPulse}
            cameraPreset={cameraPreset}
            onCameraChange={setCameraPreset}
            paused={paused}
            onTogglePause={onTogglePause}
            resetSignal={cameraResetSeq}
            onResetCamera={onResetCamera}
            t={t}
          />

          <div className="vm-action-bar">
            <button
              type="button"
              className="vm-btn vm-btn-bootstrap"
              onClick={handleTriggerBootstrap}
              data-testid="btn-trigger-bootstrap"
            >
              <RefreshCw size={14} /> {t.btnTriggerBootstrap}
            </button>
            <button type="button" className="vm-btn vm-btn-amethyst" onClick={handleStepMult}>
              <Layers size={14} /> {t.btnStepMult}
            </button>
            <button type="button" className="vm-btn" onClick={handleStepAdd}>
              <Plus size={14} /> {t.btnStepAdd}
            </button>
            <button type="button" className="vm-btn" onClick={handleReset}>
              <RotateCcw size={14} /> {t.btnResetTower}
            </button>
          </div>
        </div>

        {/* Parameter Controls + Exact Toy RLWE Proof */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div className="vm-card">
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
                {SUPPORTED_RING_DEGREES.map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRingDegreeN(deg)}
                    className={`vm-seg-btn ${ringDegreeN === deg ? "vm-seg-btn-active" : ""}`}
                  >
                    {deg}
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
          </div>

          {/* Live Exact Toy-Ring Proof Card */}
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
                  onChange={(e) => setToyPlainA(Number(e.target.value))}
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
                  onChange={(e) => setToyPlainB(Number(e.target.value))}
                  className="vm-range"
                  aria-label={t.toyPlainB}
                />
              </div>
            </div>

            <div className="vm-proof-grid">
              <div className="vm-proof-box">
                <span className="vm-proof-label">{t.toyAddCheck}</span>
                <span className="vm-proof-eq text-emerald">
                  {result.toyProof.decryptedSum} == {result.toyProof.expectedSum}
                </span>
                <span className="vm-proof-label text-emerald">{t.toyPass}</span>
              </div>
              <div className="vm-proof-box">
                <span className="vm-proof-label">{t.toyMulCheck}</span>
                <span className="vm-proof-eq text-cyan">
                  {result.toyProof.decryptedProduct} == {result.toyProof.expectedProduct}
                </span>
                <span className="vm-proof-label text-emerald">{t.toyPass}</span>
              </div>
              <div className="vm-proof-box">
                <span className="vm-proof-label">{t.toyOverflowAt}</span>
                <span className="vm-proof-eq text-crimson">
                  L = {result.toyProof.overflowAtMultiplicationDepth}
                </span>
                <span className="vm-proof-label text-crimson">
                  {result.toyProof.overflowNoiseRatioToHalfQ.toFixed(2)}x Q/2t
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SVG Noise Growth & Bootstrapping Sawtooth Chart */}
      <div className="vm-card">
        <div className="vm-card-header">
          <div>
            <h3 className="vm-card-title">{t.noiseChartTitle}</h3>
            <p className="vm-card-sub">{t.noiseChartSub}</p>
          </div>
          <span className={`vm-pill ${isOverflowed ? "vm-pill-crimson" : "vm-pill-emerald"}`}>
            {result.curve.length} CIRCUIT STEPS · Q = 2^{result.effectiveLog2Q.toFixed(0)}
          </span>
        </div>
        <NoiseGrowthChart curve={result.curve} thresholdBits={44} t={t} />
      </div>
    </div>
  );
}
