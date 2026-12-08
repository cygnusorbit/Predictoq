import type { Point } from "@/scanner/types";

export type RollAdjusted = { series: Point[]; rolls: string[] };

const monthOf = (date: string) => date.slice(0, 7);

/**
 * Front-month futures jump on the day the front contract expires: the price moves from the old front
 * contract to the next one, which is not a market move. This builds a continuous price index in which
 * that day's change is measured against the next contract's close the day before (like for like).
 *
 * A day counts as a roll when today's front price is much closer to yesterday's second-month price than to
 * yesterday's front price, and the gap between the two months was at least minSpreadPct. At most one roll
 * is kept per calendar month (the clearest one), because each contract expires once a month.
 * Both series must be sorted by date. Only dates present in both are used.
 * The index starts at the first front price and is always positive.
 */
export function rollAdjusted(front: Point[], second: Point[], minSpreadPct = 0.2): RollAdjusted {
  const secondByDate = new Map(second.map((p) => [p.date, p.value]));
  const rows = front.filter((p) => p.value > 0 && (secondByDate.get(p.date) ?? 0) > 0);
  const out: Point[] = [];
  const first = rows[0];
  if (!first) return { series: out, rolls: [] };

  const gain = new Map<number, number>();
  const bestByMonth = new Map<string, { i: number; gain: number }>();
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const cur = rows[i]!;
    const prevSecond = secondByDate.get(prev.date)!;
    const spread = Math.abs(Math.log(prevSecond / prev.value)) * 100;
    if (spread < minSpreadPct) continue;
    const sameContract = Math.abs(Math.log(cur.value / prev.value));
    const nextContract = Math.abs(Math.log(cur.value / prevSecond));
    const g = sameContract - nextContract;
    if (g <= 0.5 * (spread / 100)) continue;
    gain.set(i, g);
    const m = monthOf(cur.date);
    const best = bestByMonth.get(m);
    if (!best || g > best.gain) bestByMonth.set(m, { i, gain: g });
  }
  const rollRows = new Set([...bestByMonth.values()].map((b) => b.i));

  let level = first.value;
  out.push({ date: first.date, value: level });
  const rolls: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const cur = rows[i]!;
    const base = rollRows.has(i) ? secondByDate.get(prev.date)! : prev.value;
    if (rollRows.has(i)) rolls.push(cur.date);
    level = level * (cur.value / base);
    out.push({ date: cur.date, value: level });
  }
  return { series: out, rolls };
}
