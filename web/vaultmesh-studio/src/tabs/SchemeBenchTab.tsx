import { startTransition, useDeferredValue, useMemo, useState } from "react";
import BenchChart from "../components/BenchChart";
import { getSchemeAccent, runSchemeBenchmark, SUPPORTED_RING_DEGREES } from "../engine/fheEngine";
import type { RingDegree } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface SchemeBenchTabProps {
  t: TranslationPack;
}

export default function SchemeBenchTab({ t }: SchemeBenchTabProps) {
  const [securityBits, setSecurityBits] = useState<128 | 192 | 256>(128);
  const [targetDepth, setTargetDepth] = useState<number>(8);
  const [chartRingN, setChartRingN] = useState<RingDegree>(16384);

  const deferredTargetDepth = useDeferredValue(targetDepth);
  const deferredSecurityBits = useDeferredValue(securityBits);

  const bench = useMemo(
    () => runSchemeBenchmark(deferredTargetDepth, deferredSecurityBits),
    [deferredTargetDepth, deferredSecurityBits]
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="vm-card">
        <div className="vm-card-header">
          <div>
            <h2 className="vm-card-title">{t.benchTitle}</h2>
            <p className="vm-card-sub">{t.benchSub}</p>
          </div>
        </div>

        <div className="vm-grid-1-1">
          <div className="vm-control-group">
            <div className="vm-control-row">
              <span>{t.securityLevelLabel}</span>
              <span className="vm-control-val">{securityBits}-bit HE Standard</span>
            </div>
            <div className="vm-seg-group">
              {([128, 192, 256] as const).map((bits) => (
                <button
                  key={bits}
                  type="button"
                  onClick={() => startTransition(() => setSecurityBits(bits))}
                  className={`vm-seg-btn ${securityBits === bits ? "vm-seg-btn-active" : ""}`}
                >
                  {bits}-bit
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
              value={targetDepth}
              onChange={(e) => setTargetDepth(Number(e.target.value))}
              className="vm-range"
              aria-label={t.targetDepthLabel}
            />
          </div>
        </div>

        <div className="vm-grid-1-1">
          <div className="vm-kpi-card">
            <span className="vm-kpi-label">{t.benchFastest}</span>
            <span className="vm-kpi-value text-emerald">{bench.fastestSchemeForDepth}</span>
            <span className="vm-kpi-meta">Min total eval + bootstrap latency for L={targetDepth}</span>
          </div>
          <div className="vm-kpi-card">
            <span className="vm-kpi-label">{t.benchHighestTp}</span>
            <span className="vm-kpi-value text-amethyst">{bench.highestThroughputScheme}</span>
            <span className="vm-kpi-meta">Amortized SIMD batched slots / multiplication cycle</span>
          </div>
        </div>
      </div>

      {/* Log-Scale Chart */}
      <div className="vm-card">
        <div className="vm-card-header">
          <div>
            <h3 className="vm-card-title">{t.benchChartTitle}</h3>
            <p className="vm-card-sub">N = {chartRingN} · {securityBits}-bit classical security</p>
          </div>
          <div className="vm-seg-group" style={{ width: 260, maxWidth: "100%" }}>
            {SUPPORTED_RING_DEGREES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setChartRingN(n)}
                className={`vm-seg-btn ${chartRingN === n ? "vm-seg-btn-active" : ""}`}
              >
                {n / 1024}K
              </button>
            ))}
          </div>
        </div>
        <BenchChart rows={bench.rows} selectedRingN={chartRingN} t={t} />
      </div>

      {/* Full Matrix Table */}
      <div className="vm-card">
        <div className="vm-table-wrap">
          <table className="vm-table">
            <thead>
              <tr>
                <th>{t.benchTableScheme}</th>
                <th>{t.benchTableRing}</th>
                <th>{t.benchTableMaxQ}</th>
                <th>{t.benchTableSlots}</th>
                <th>{t.benchTableCtSize}</th>
                <th>{t.benchTableMult}</th>
                <th>{t.benchTableBootstrap}</th>
                <th>{t.benchTableThroughput}</th>
                <th>{t.benchTableMaxDepth}</th>
              </tr>
            </thead>
            <tbody>
              {bench.rows.map((row) => (
                <tr key={`${row.scheme}-${row.ringDegreeN}`}>
                  <td style={{ color: getSchemeAccent(row.scheme), fontWeight: 700 }}>{row.scheme}</td>
                  <td>{row.ringDegreeN}</td>
                  <td>{row.maxLog2Q}b</td>
                  <td>{row.batchSlots.toLocaleString()}</td>
                  <td>{row.ciphertextSizeKb.toFixed(1)} KB</td>
                  <td>{(row.multLatencyMs + row.rescaleLatencyMs).toFixed(2)} ms</td>
                  <td>{row.bootstrapLatencyMs.toFixed(1)} ms</td>
                  <td className="text-cyan">{row.throughputOpsPerSec.toLocaleString()}</td>
                  <td>{row.supportsUnlimitedDepthGateBootstrap ? "UNLIMITED (PBS)" : `L = ${row.maxDepthWithoutBootstrap}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
