import type { GameCode } from "@/lib/lottery/normalize";

export type DrawRef = { drawKey: string; drawDate: string };
export type Freshness = { code: GameCode; latest: string | null; daysSince: number | null; overdue: boolean; missing: string[] };

/** Days without a new stored draw before we call a game overdue (Singapore draws several times a week, Thailand about twice a month). */
export const MAX_QUIET_DAYS: Record<GameCode, number> = {
  sg_toto: 5,
  sg_4d: 5,
  th_glo: 20,
  my_magnum_4d: 5,
  my_magnum_mgold: 5,
  my_magnum_jackpot_gold: 5,
  my_magnum_life: 5,
  my_magnum_powerball: Number.POSITIVE_INFINITY, // ended on 2018-04-22, so it is never overdue
};

const DAY = 86_400_000;

/** Draw numbers missing between the newest stored ones. Only Singapore keys are plain numbers. Thai keys are dates and Magnum keys look like 460/26 (the counter wraps and skips on closure days), so those are never checked here. */
export function missingKeys(code: GameCode, rows: DrawRef[]): string[] {
  if (code === "th_glo" || code.startsWith("my_")) return [];
  const nums = rows.map((r) => (/^\d+$/.test(r.drawKey) ? Number(r.drawKey) : NaN));
  if (nums.length === 0 || nums.some(Number.isNaN)) return [];
  const have = new Set(nums);
  const out: string[] = [];
  for (let n = Math.min(...nums); n <= Math.max(...nums); n++) if (!have.has(n)) out.push(String(n));
  return out;
}

/** Is the newest stored draw recent enough, and are any draw numbers missing among the `rows` given (newest draws)? */
export function assessGame(code: GameCode, rows: DrawRef[], now: Date): Freshness {
  const latest = rows.map((r) => r.drawDate.slice(0, 10)).sort().pop() ?? null;
  const daysSince = latest === null ? null : Math.floor((now.getTime() - new Date(`${latest}T00:00:00Z`).getTime()) / DAY);
  return { code, latest, daysSince, overdue: daysSince === null || daysSince > MAX_QUIET_DAYS[code], missing: missingKeys(code, rows) };
}

const NAME: Record<GameCode, string> = { sg_toto: "TOTO", sg_4d: "4D", th_glo: "Thailand", my_magnum_4d: "Magnum 4D", my_magnum_mgold: "mgold", my_magnum_jackpot_gold: "4D Jackpot Gold", my_magnum_life: "Magnum Life", my_magnum_powerball: "Magnum Powerball" };

/** One line for the daily note. */
export function formatFreshnessNote(items: Freshness[]): string {
  const parts = items.map((f) => {
    if (f.latest === null) return `${NAME[f.code]} no draws stored`;
    const flags = [f.overdue ? `OVERDUE, ${f.daysSince} days old` : "ok", ...(f.missing.length > 0 ? [`missing draw ${f.missing.slice(0, 5).join(", ")}${f.missing.length > 5 ? "..." : ""}`] : [])];
    return `${NAME[f.code]} ${f.latest} (${flags.join("; ")})`;
  });
  return `Lottery data: ${parts.join(" | ")}.`;
}
