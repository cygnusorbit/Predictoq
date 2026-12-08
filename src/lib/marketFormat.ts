export type Point = { date: string; value: number };

export const GROUPS = ["Energy", "Grains", "Inventory", "Positioning"] as const;
export type Group = (typeof GROUPS)[number];

/** Which Markets tab a series belongs to. Order of checks matters. */
export function groupOf(code: string): Group {
  if (code.startsWith("CFTC_")) return "Positioning";
  if (code.includes("STOCKS") || code.includes("STORAGE")) return "Inventory";
  if (code.includes("CORN")) return "Grains";
  return "Energy";
}

export type Summary = {
  last: number;
  prev: number | null;
  change: number | null;
  changePct: number | null;
  latestDate: string;
};

/** Latest value and the move since the previous observation. `points` must be oldest first. */
export function summarize(points: Point[]): Summary | null {
  const lastPoint = points[points.length - 1];
  if (!lastPoint) return null;
  const prevPoint = points[points.length - 2];
  const prev = prevPoint ? prevPoint.value : null;
  const change = prev === null ? null : lastPoint.value - prev;
  const changePct = prev === null || prev === 0 || change === null ? null : (change / Math.abs(prev)) * 100;
  return { last: lastPoint.value, prev, change, changePct, latestDate: lastPoint.date };
}

const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatValue(v: number): string {
  return Math.abs(v) >= 1000 ? nf0.format(v) : nf2.format(v);
}

/** "▲ +1.23%" or "▼ -0.40%". Direction is shown by arrow and sign, never by color alone. */
export function formatChange(pct: number | null): { text: string; dir: "up" | "down" | "flat" } {
  if (pct === null) return { text: "-", dir: "flat" };
  if (Math.abs(pct) < 0.005) return { text: "0.00%", dir: "flat" };
  const arrow = pct > 0 ? "▲" : "▼";
  const sign = pct > 0 ? "+" : "-";
  return { text: `${arrow} ${sign}${nf2.format(Math.abs(pct))}%`, dir: pct > 0 ? "up" : "down" };
}

/** "▲ +1,234" for series where a percent move is not meaningful (net positions can cross zero). */
export function formatDelta(change: number | null): { text: string; dir: "up" | "down" | "flat" } {
  if (change === null) return { text: "-", dir: "flat" };
  if (change === 0) return { text: "0", dir: "flat" };
  const sign = change > 0 ? "+" : "-";
  return { text: `${change > 0 ? "▲" : "▼"} ${sign}${nf0.format(Math.abs(change))}`, dir: change > 0 ? "up" : "down" };
}

/** Keeps one point per date (the later one wins). Input must be ordered by date. */
export function dedupeByDate(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && last.date === p.date) out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}
