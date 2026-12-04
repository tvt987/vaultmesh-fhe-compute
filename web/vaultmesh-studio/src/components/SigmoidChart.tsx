import type { SigmoidComparisonPoint } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface SigmoidChartProps {
  points: SigmoidComparisonPoint[];
  activeLogit: number;
  encryptedProb: number;
  decryptionValid: boolean;
  t: TranslationPack;
}

export default function SigmoidChart({
  points,
  activeLogit,
  encryptedProb,
  decryptionValid,
  t
}: SigmoidChartProps) {
  const width = 620;
  const height = 225;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (x: number) => padL + ((x + 4) / 8) * plotW;
  const toY = (y: number) => padT + plotH - Math.min(1, Math.max(0, y)) * plotH;

  const exactPath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.x).toFixed(1)},${toY(p.exactSigmoid).toFixed(1)}`)
    .join(" ");

  const polyPath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(p.x).toFixed(1)},${toY(p.degree3Poly).toFixed(1)}`)
    .join(" ");

  const clampedX = Math.max(-4, Math.min(4, activeLogit));
  const dotX = toX(clampedX);
  const dotY = toY(encryptedProb);

  return (
    <div className="vm-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="vm-svg-chart" role="img" aria-label={t.sigmoidChartTitle}>
        {[0, 0.25, 0.5, 0.75, 1.0].map((v) => (
          <g key={v}>
            <line x1={padL} y1={toY(v)} x2={width - padR} y2={toY(v)} stroke="#1E293B" strokeWidth="1" />
            <text x={padL - 8} y={toY(v) + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono">
              {v.toFixed(2)}
            </text>
          </g>
        ))}

        {[-4, -2, 0, 2, 4].map((x) => (
          <g key={x}>
            <line x1={toX(x)} y1={padT} x2={toX(x)} y2={height - padB} stroke="#1E293B" strokeWidth="1" />
            <text x={toX(x)} y={height - 10} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono">
              {x > 0 ? `+${x}` : x}
            </text>
          </g>
        ))}

        <path d={exactPath} fill="none" stroke="#22D3EE" strokeWidth="2.4" />
        <path d={polyPath} fill="none" stroke="#A855F7" strokeWidth="2.4" strokeDasharray="6 4" />

        <line x1={dotX} y1={padT} x2={dotX} y2={height - padB} stroke={decryptionValid ? "#10B981" : "#F43F5E"} strokeDasharray="3 3" strokeWidth="1.2" />
        <circle cx={dotX} cy={dotY} r="5.5" fill={decryptionValid ? "#10B981" : "#F43F5E"} stroke="#0B0F19" strokeWidth="2" />
      </svg>

      <div className="vm-legend-row" style={{ marginTop: 8 }}>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#22D3EE" }} /> Exact Sigmoid 1/(1+e^-z)
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#A855F7" }} /> Cubic Poly 0.5 + 0.197z - 0.004z^3
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: decryptionValid ? "#10B981" : "#F43F5E" }} /> Active Ciphertext Output (z={activeLogit.toFixed(2)})
        </span>
      </div>
    </div>
  );
}
