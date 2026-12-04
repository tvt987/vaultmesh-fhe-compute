import { getSchemeAccent } from "../engine/fheEngine";
import type { RingDegree, SchemeBenchRow } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

interface BenchChartProps {
  rows: SchemeBenchRow[];
  selectedRingN: RingDegree;
  t: TranslationPack;
}

export default function BenchChart({ rows, selectedRingN, t }: BenchChartProps) {
  const filtered = rows.filter((r) => r.ringDegreeN === selectedRingN);
  const width = 640;
  const height = 220;
  const padL = 70;
  const padR = 24;
  const padT = 22;
  const padB = 30;
  const plotW = width - padL - padR;

  const maxLogBoot = Math.log10(Math.max(20, ...filtered.map((r) => r.bootstrapLatencyMs)) * 1.4);

  return (
    <div className="vm-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="vm-svg-chart" role="img" aria-label={t.benchChartTitle}>
        {[1, 10, 100, 1000, 10000].map((ms) => {
          const frac = Math.log10(ms) / maxLogBoot;
          if (frac > 1.02) return null;
          const x = padL + frac * plotW;
          return (
            <g key={ms}>
              <line x1={x} y1={padT} x2={x} y2={height - padB} stroke="#1E293B" strokeWidth="1" />
              <text x={x} y={height - 10} textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono">
                {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
              </text>
            </g>
          );
        })}

        {filtered.map((row, idx) => {
          const y = padT + idx * 54 + 12;
          const barW = Math.max(12, (Math.log10(Math.max(1, row.bootstrapLatencyMs)) / maxLogBoot) * plotW);
          const accent = getSchemeAccent(row.scheme);
          const labelInside = padL + barW > width - 210;
          return (
            <g key={row.scheme}>
              <text x={padL - 10} y={y + 18} textAnchor="end" fill="#E2E8F0" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono">
                {row.scheme}
              </text>
              <rect x={padL} y={y} width={plotW} height={26} rx="6" fill="#131A2A" />
              <rect x={padL} y={y} width={barW} height={26} rx="6" fill={accent} fillOpacity="0.82" />
              <text
                x={labelInside ? padL + barW - 10 : padL + barW + 8}
                y={y + 17}
                textAnchor={labelInside ? "end" : "start"}
                fill={labelInside ? "#0B0F19" : "#F8FAFC"}
                fontWeight={labelInside ? "700" : "500"}
                fontSize="10.5"
                fontFamily="JetBrains Mono"
              >
                {row.bootstrapLatencyMs.toFixed(1)} ms ({row.throughputOpsPerSec.toLocaleString()} ops/s)
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
