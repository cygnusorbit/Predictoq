import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { lotteryDraws, lotteryGames, lotteryResults } from "@/lib/db/schema";
import { toDbTime } from "@/lib/time";
import { fingerprint, type DrawInput, type GameCode, type MagnumGameCode } from "@/lib/lottery/normalize";
import { DRAW_STATUS } from "@/lib/lottery/countries";

export const LOTTERY_GAMES: Array<{
  code: GameCode | MagnumGameCode; country: string; name: string; timezone: string; sourceName: string; sourceUrl: string;
}> = [
  { code: "sg_toto", country: "SG", name: "Singapore TOTO", timezone: "Asia/Singapore", sourceName: "Singapore Pools", sourceUrl: "https://www.singaporepools.com.sg/" },
  { code: "sg_4d", country: "SG", name: "Singapore 4D", timezone: "Asia/Singapore", sourceName: "Singapore Pools", sourceUrl: "https://www.singaporepools.com.sg/" },
  { code: "th_glo", country: "TH", name: "Thai Government Lottery", timezone: "Asia/Bangkok", sourceName: "Government Lottery Office (GLO)", sourceUrl: "https://www.glo.or.th/" },
  { code: "my_magnum_4d", country: "MY", name: "Magnum 4D", timezone: "Asia/Kuala_Lumpur", sourceName: "Magnum 4D", sourceUrl: "https://www.magnum4d.my/results/draw-results" },
  { code: "my_magnum_life", country: "MY", name: "Magnum Life", timezone: "Asia/Kuala_Lumpur", sourceName: "Magnum 4D", sourceUrl: "https://www.magnum4d.my/results/draw-results" },
  { code: "my_magnum_powerball", country: "MY", name: "Magnum Powerball", timezone: "Asia/Kuala_Lumpur", sourceName: "Magnum 4D", sourceUrl: "https://www.magnum4d.my/results/draw-results" },
];

/** Makes sure every game row exists; returns code -> id. */
export async function ensureLotteryGames(): Promise<Map<string, number>> {
  const db = getDb();
  await db.insert(lotteryGames).ignore().values(LOTTERY_GAMES);
  const rows = await db.select().from(lotteryGames);
  return new Map(rows.map((r) => [r.code, r.id]));
}

export type AddReport = { added: number; skipped: number; conflicts: string[] };

/**
 * Where an imported file comes from. "official" draws are shown on the site and in statistics.
 * Third-party archive draws are saved with their own status, so they stay apart from official data until someone decides otherwise.
 */
export const IMPORT_SOURCES: Record<string, { status: string; label?: string }> = {
  official: { status: DRAW_STATUS.official },
  huayreview: { status: DRAW_STATUS.archive, label: "huayreview.net (CC BY 4.0)" },
};

/**
 * Stores draws. Safe to run again: a draw already stored is skipped.
 * A stored draw whose numbers differ from the new copy is NOT overwritten; it is reported as a conflict.
 */
export async function addLotteryDraws(
  inputs: DrawInput[],
  collectedAt = new Date().toISOString(),
  dryRun = false,
  opts: { status?: string; source?: string } = {},
): Promise<AddReport> {
  const db = getDb();
  const gameId = await ensureLotteryGames();
  const report: AddReport = { added: 0, skipped: 0, conflicts: [] };
  const stamp = toDbTime(collectedAt);

  for (const code of new Set(inputs.map((i) => i.gameCode))) {
    const gid = gameId.get(code);
    if (gid === undefined) throw new Error(`Unknown lottery game: ${code}`);
    const mine = inputs.filter((i) => i.gameCode === code);

    const existing = await db.select().from(lotteryDraws).where(eq(lotteryDraws.gameId, gid));
    const idByKey = new Map(existing.map((d) => [d.drawKey, d.id]));
    const storedPrints = new Map<number, string>();
    if (existing.length > 0) {
      const ids = existing.map((d) => d.id);
      for (let i = 0; i < ids.length; i += 500) {
        const part = await db.select().from(lotteryResults).where(inArray(lotteryResults.drawId, ids.slice(i, i + 500)));
        const grouped = new Map<number, typeof part>();
        for (const r of part) grouped.set(r.drawId, [...(grouped.get(r.drawId) ?? []), r]);
        for (const [drawId, rs] of grouped) storedPrints.set(drawId, fingerprint(rs));
      }
    }

    for (const d of mine) {
      const have = idByKey.get(d.drawKey);
      if (have !== undefined) {
        if (storedPrints.get(have) !== fingerprint(d.results)) report.conflicts.push(`${code} ${d.drawKey}`);
        else report.skipped += 1;
        continue;
      }
      if (dryRun) {
        report.added += 1;
        continue;
      }
      const [res] = await db.insert(lotteryDraws).values({
        gameId: gid,
        drawKey: d.drawKey,
        drawDate: d.drawDate,
        status: opts.status ?? DRAW_STATUS.official,
        details: JSON.stringify(opts.source ? { ...d.details, source: opts.source } : d.details),
        collectedAt: stamp,
      });
      const drawId = res.insertId;
      await db.insert(lotteryResults).values(
        d.results.map((r) => ({ drawId, tier: r.tier, position: r.position, value: r.value, prizeAmount: r.prizeAmount })),
      );
      report.added += 1;
    }
  }
  return report;
}

export type GameCount = { code: string; draws: number; archive: number; first: string | null; last: string | null; results: number };

/** What is stored now, for checking an import. */
export async function lotteryCounts(): Promise<GameCount[]> {
  const db = getDb();
  const games = await db.select().from(lotteryGames);
  const out: GameCount[] = [];
  for (const g of games) {
    const [d] = await db
      .select({ n: sql<number>`count(*)`, first: sql<string | null>`min(${lotteryDraws.drawDate})`, last: sql<string | null>`max(${lotteryDraws.drawDate})` })
      .from(lotteryDraws)
      .where(and(eq(lotteryDraws.gameId, g.id), eq(lotteryDraws.status, DRAW_STATUS.official)));
    const [a] = await db
      .select({ n: sql<number>`count(*)` })
      .from(lotteryDraws)
      .where(and(eq(lotteryDraws.gameId, g.id), eq(lotteryDraws.status, DRAW_STATUS.archive)));
    const [r] = await db
      .select({ n: sql<number>`count(*)` })
      .from(lotteryResults)
      .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
      .where(and(eq(lotteryDraws.gameId, g.id)));
    out.push({ code: g.code, draws: Number(d?.n ?? 0), archive: Number(a?.n ?? 0), first: d?.first ?? null, last: d?.last ?? null, results: Number(r?.n ?? 0) });
  }
  return out;
}
