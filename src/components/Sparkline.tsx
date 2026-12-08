type Props = { values: number[]; width?: number; height?: number; label?: string; tone?: "up" | "down" | "flat" };

/** Tiny line chart. Colour follows the move (up or down) through tokens. */
export function Sparkline({ values, width = 96, height = 28, label = "Recent values", tone }: Props) {
  if (values.length < 2) return <span className="muted">-</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const pts = values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`)
    .join(" ");
  const first = values[0] ?? 0;
  const last = values[values.length - 1] ?? 0;
  const cls = tone === "flat" ? "muted" : (tone ?? (last >= first ? "up" : "down"));
  return (
    <svg className={`spark ${cls}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
