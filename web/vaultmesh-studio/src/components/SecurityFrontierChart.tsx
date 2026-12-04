import type { RingDegree, SecurityFrontierPoint } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface SecurityFrontierChartProps {
  frontier: SecurityFrontierPoint[];
  activeRingN: RingDegree;
  activeLog2Q: number;
  isSafe: boolean;
  t: TranslationPack;
}

export default function SecurityFrontierChart({
  frontier,
  activeRingN,
  activeLog2Q,
  isSafe,
  t
}: SecurityFrontierChartProps) {
  const width = 620;
  const height = 220;
  const padL = 52;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxQ = 1000;

  const toX = (idx: number) => padL + (idx / Math.max(1, frontier.length - 1)) * plotW;
  const toY = (q: number) => padT + plotH - (Math.min(maxQ, Math.max(0, q)) / maxQ) * plotH;

  const line128 = frontier.map((f, i) => `${i === 0 ? "M" : "L"}${toX(i)},${toY(f.maxLog2Q128)}`).join(" ");
  const line192 = frontier.map((f, i) => `${i === 0 ? "M" : "L"}${toX(i)},${toY(f.maxLog2Q192)}`).join(" ");
  const line256 = frontier.map((f, i) => `${i === 0 ? "M" : "L"}${toX(i)},${toY(f.maxLog2Q256)}`).join(" ");

  const activeIdx = Math.max(0, frontier.findIndex((f) => f.ringDegreeN === activeRingN));
  const dotX = toX(activeIdx);
  const dotY = toY(activeLog2Q);

  return (
    <div className="vm-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="vm-svg-chart" role="img" aria-label={t.secFrontierTitle}>
        {[0, 250, 500, 750, 1000].map((q) => (
          <g key={q}>
            <line x1={padL} y1={toY(q)} x2={width - padR} y2={toY(q)} stroke="#1E293B" strokeWidth="1" />
            <text x={padL - 8} y={toY(q) + 4} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono">
              {q}b
            </text>
          </g>
        ))}

        <path d={line128} fill="none" stroke="#F59E0B" strokeWidth="2.2" />
        <path d={line192} fill="none" stroke="#22D3EE" strokeWidth="2.2" />
        <path d={line256} fill="none" stroke="#10B981" strokeWidth="2.2" />

        {frontier.map((f, i) => (
          <g key={f.ringDegreeN}>
            <circle cx={toX(i)} cy={toY(f.maxLog2Q128)} r="3.5" fill="#F59E0B" />
            <circle cx={toX(i)} cy={toY(f.maxLog2Q192)} r="3.5" fill="#22D3EE" />
            <circle cx={toX(i)} cy={toY(f.maxLog2Q256)} r="3.5" fill="#10B981" />
            <text x={toX(i)} y={height - 10} textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono">
              N={f.ringDegreeN}
            </text>
          </g>
        ))}

        {/* Active configuration marker */}
        <circle
          cx={dotX}
          cy={dotY}
          r="6.5"
          fill={isSafe ? "#A855F7" : "#F43F5E"}
          stroke="#F8FAFC"
          strokeWidth="2"
        />
      </svg>

      <div className="vm-legend-row" style={{ marginTop: 8 }}>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#F59E0B" }} /> 128-bit Bound
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#22D3EE" }} /> 192-bit Bound
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: "#10B981" }} /> 256-bit Bound
        </span>
        <span className="vm-legend-item">
          <span className="vm-dot" style={{ background: isSafe ? "#A855F7" : "#F43F5E" }} /> Active (N={activeRingN}, log2Q={activeLog2Q})
        </span>
      </div>
    </div>
  );
}
