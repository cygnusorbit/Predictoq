import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { lotteryDraws, lotteryGames, lotteryPickSets, lotteryResults } from "@/lib/db/schema";
import { generateTotoSets, upcomingTotoDates } from "@/lib/lottery/picks";
import { matchedCount, parsePickNumbers } from "@/lib/lottery/view";
import { toDbTime } from "@/lib/time";
import { archiveSettingKey, countedStatuses, DRAW_STATUS } from "@/lib/lottery/countries";
import { getSettingValues } from "@/lib/settings";

async function totoGameId(): Promise<number> {
  const [g] = await getDb().select().from(lotteryGames).where(eq(lotteryGames.code, "sg_toto"));
  if (!g) throw new Error("Singapore TOTO is not in the database yet. Run npm run import-lottery first.");
  return g.id;
}

/** Main numbers of every counted TOTO draw (same rule as the pages), oldest first. */
export async function getTotoHistory(): Promise<number[][]> {
  const db = getDb();
  const gid = await totoGameId();
  const settings = await getSettingValues();
  const statuses = countedStatuses("sg_toto", settings[archiveSettingKey("sg_toto")]);
  const draws = await db.select().from(lotteryDraws).where(and(eq(lotteryDraws.gameId, gid), inArray(lotteryDraws.status, statuses))).orderBy(asc(lotteryDraws.drawDate), asc(lotteryDraws.id));
  if (draws.length === 0) return [];
  const rows = await db
    .select()
    .from(lotteryResults)
    .where(and(inArray(lotteryResults.drawId, draws.map((d) => d.id)), eq(lotteryResults.tier, "main")));
  const byDraw = new Map<number, number[]>();
  for (const r of rows) byDraw.set(r.drawId, [...(byDraw.get(r.drawId) ?? []), Number(r.value)]);
  return draws.map((d) => (byDraw.get(d.id) ?? []).sort((a, b) => a - b)).filter((n) => n.length === 6);
}

export type LockReport = { locked: string[]; alreadyLocked: string[] };

/**
 * Locks data-only lists for the next TOTO draws. A date that already has lists is left alone, so a locked list is never edited.
 */
export async function lockTotoPicks(opts: { draws: number; sets: number; now?: Date }): Promise<LockReport> {
  const db = getDb();
  const gid = await totoGameId();
  const now = opts.now ?? new Date();
  const history = await getTotoHistory();
  const report: LockReport = { locked: [], alreadyLocked: [] };
  for (const date of upcomingTotoDates(now, opts.draws)) {
    const have = await db
      .select({ id: lotteryPickSets.id })
      .from(lotteryPickSets)
      .where(and(eq(lotteryPickSets.gameId, gid), eq(lotteryPickSets.targetDate, date), eq(lotteryPickSets.method, "data_only")));
    if (have.length > 0) {
      report.alreadyLocked.push(date);
      continue;
    }
    const sets = generateTotoSets(history, { sets: opts.sets, seed: `toto-${date}` });
    await db.insert(lotteryPickSets).values(
      sets.map((s) => ({ gameId: gid, targetDate: date, method: "data_only", numbers: s.numbers.join(" "), reason: s.reason, lockedAt: toDbTime(now.toISOString()) })),
    );
    report.locked.push(date);
  }
  return report;
}

/** Scores locked lists whose draw is now stored: how many of the six main numbers were drawn. */
export async function scoreTotoPicks(now: Date = new Date()): Promise<number> {
  const db = getDb();
  const gid = await totoGameId();
  const open = await db.select().from(lotteryPickSets).where(and(eq(lotteryPickSets.gameId, gid), isNull(lotteryPickSets.matched)));
  if (open.length === 0) return 0;
  const dates = [...new Set(open.map((p) => p.targetDate))];
  // A locked list is scored only against an official result.
  const draws = await db.select().from(lotteryDraws).where(and(eq(lotteryDraws.gameId, gid), eq(lotteryDraws.status, DRAW_STATUS.official), inArray(lotteryDraws.drawDate, dates)));
  if (draws.length === 0) return 0;
  const rows = await db
    .select()
    .from(lotteryResults)
    .where(and(inArray(lotteryResults.drawId, draws.map((d) => d.id)), eq(lotteryResults.tier, "main")));
  const winningByDate = new Map<string, string[]>();
  for (const d of draws) winningByDate.set(d.drawDate, rows.filter((r) => r.drawId === d.id).map((r) => r.value));
  let scored = 0;
  for (const p of open) {
    const winning = winningByDate.get(p.targetDate);
    if (!winning || winning.length !== 6) continue;
    await db
      .update(lotteryPickSets)
      .set({ matched: matchedCount(parsePickNumbers(p.numbers), winning), scoredAt: toDbTime(now.toISOString()) })
      .where(eq(lotteryPickSets.id, p.id));
    scored++;
  }
  return scored;
}
