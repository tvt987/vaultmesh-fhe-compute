import type { NoiseStepPoint } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface NoiseGrowthChartProps {
  curve: NoiseStepPoint[];
  thresholdBits: number;
  t: TranslationPack;
}

export default function NoiseGrowthChart({ curve, thresholdBits, t }: NoiseGrowthChartProps) {
  const width = 680;
  const height = 235;
  const padL = 52;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxBits = Math.max(
    64,
    ...curve.map((c) => Math.max(c.modulusBits, c.noiseBits, c.remainingBudgetBits))
  );

  const count = Math.max(1, curve.length - 1);
  const toX = (idx: number) => padL + (idx / count) * plotW;
  const toY = (bits: number) => padT + plotH - (Math.min(maxBits, Math.max(0, bits)) / maxBits) * plotH;

  const budgetPath = curve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(pt.remainingBudgetBits).toFixed(1)}`)
    .join(" ");

  const noisePath = curve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(pt.noiseBits).toFixed(1)}`)
    .join(" ");

  const thresholdY = toY(thresholdBits);

  return (
    <div className="vm-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="vm-svg-chart" role="img" aria-label={t.noiseChartTitle}>
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
          const val = Math.round(maxBits * frac);
          const y = toY(val);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E293B" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono">
                {val}b
              </text>
            </g>
          );
        })}

        {/* Threshold line */}
        <line
          x1={padL}
          y1={thresholdY}
          x2={width - padR}
          y2={thresholdY}
          stroke="#F59E0B"
          strokeDasharray="5 4"
          strokeWidth="1.4"
        />

        {/* Bootstrap vertical markers */}
        {curve.map((pt, i) =>
          pt.bootstrapped ? (
            <g key={`boot-${pt.step}`}>
              <line
                x1={toX(i)}
                y1={padT}
                x2={toX(i)}
                y2={height - padB}
                stroke="#22D3EE"
                strokeDasharray="3 3"
                strokeWidth="1.4"
              />
              <circle cx={toX(i)} cy={toY(pt.remainingBudgetBits)} r="5" fill="#22D3EE" />
            </g>
          ) : null
        )}

        {/* Noise growth polyline */}
        <path d={noisePath} fill="none" stroke="#F43F5E" strokeWidth="2.2" />

        {/* Remaining budget polyline */}
        <path d={budgetPath} fill="none" stroke="#10B981" strokeWidth="2.6" />

        {/* Data points */}
        {curve.map((pt, i) => (
          <circle
            key={pt.step}
            cx={toX(i)}
            cy={toY(pt.remainingBudgetBits)}
            r={pt.overflowed ? 4.2 : 3}
            fill={pt.overflowed ? "#F43F5E" : pt.bootstrapped ? "#22D3EE" : "#10B981"}
          />
        ))}

        {/* X Axis labels */}
        {curve.map((pt, i) => {
          const stepStride = Math.max(1, Math.ceil(curve.length / 8));
          if (i % stepStride !== 0 && i !== curve.length - 1) return null;
          return (
            <text
              key={`x-${pt.step}`}
              x={toX(i)}
              y={height - 10}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="10"
              fontFamily="JetBrains Mono"
            >
              L{pt.depth}
            </text>
          );
        })}
      </svg>

      <div className="vm-legend-row" style={{ marginTop: 8 }}>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#10B981" }} /> {t.noiseLegendBudget}
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#F43F5E" }} /> {t.noiseLegendNoise}
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#F59E0B" }} /> {t.noiseLegendThreshold}
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#22D3EE" }} /> {t.noiseLegendBootstrap}
        </span>
      </div>
    </div>
  );
}
