import { and, asc, desc, eq, gt, gte, inArray, isNotNull, like, lt, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { lotteryDraws, lotteryGames, lotteryPickSets, lotteryResults } from "@/lib/db/schema";
import type { GameCode, GoldGameCode } from "@/lib/lottery/normalize";
import type { GoldDrawNumbers } from "@/lib/lottery/goldSearch";
import { archiveSettingKey, countedStatuses, DRAW_STATUS, numberGame, sourceGameOf } from "@/lib/lottery/countries";
import { getSettingValues } from "@/lib/settings";
import { goldenNumber, mgoldNumber, thaiTiersFor, totoGroup, buildDrawView, parsePickNumbers, type DrawView, type PickView, type StoredResult } from "@/lib/lottery/view";

async function gameIdOf(code: GameCode): Promise<number | null> {
  const [g] = await getDb().select().from(lotteryGames).where(eq(lotteryGames.code, sourceGameOf(code)));
  return g?.id ?? null;
}

/** A Magnum 4D draw counts for a gold game only when it stored that game's fields (they are saved together, or not at all). */
const GOLD_FIELD: Partial<Record<GameCode, string>> = { my_magnum_mgold: '%"mgold":%', my_magnum_jackpot_gold: '%"goldJackpot1":%' };

/** A game's stored draws, and the statuses that count in pages and statistics. */
type DrawScope = { gid: number; statuses: string[] };

/** Official draws always count; a third-party archive joins only while its admin switch (Settings > Lottery > Lottery data) is on. */
async function drawScope(code: GameCode): Promise<DrawScope | null> {
  const gid = await gameIdOf(code);
  if (gid === null) return null;
  const source = sourceGameOf(code);
  const settings = await getSettingValues();
  return { gid, statuses: countedStatuses(source, settings[archiveSettingKey(source)]) };
}

const visible = (ds: DrawScope, code?: GameCode) => {
  const base = and(eq(lotteryDraws.gameId, ds.gid), inArray(lotteryDraws.status, ds.statuses));
  const field = code === undefined ? undefined : GOLD_FIELD[code];
  return field === undefined ? base : and(base, like(lotteryDraws.details, field));
};

/** Only draws for one game, optionally between two dates (inclusive). */
const inPeriod = (ds: DrawScope, code: GameCode, period?: { from: string; to: string }) =>
  period ? and(visible(ds, code), gte(lotteryDraws.drawDate, period.from), lte(lotteryDraws.drawDate, period.to)) : visible(ds, code);

/** Newest draws first. `tiers` picks which prize tiers come back (default: the summary tiers). `period` limits them to a date range. */
export async function getRecentDraws(code: GameCode, limit: number, tiers?: string[], offset = 0, period?: { from: string; to: string }): Promise<DrawView[]> {
  const db = getDb();
  const ds = await drawScope(code);
  if (ds === null) return [];
  const draws = await db
    .select()
    .from(lotteryDraws)
    .where(inPeriod(ds, code, period))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id))
    .limit(limit)
    .offset(offset);
  if (draws.length === 0) return [];
  const rows = await db.select().from(lotteryResults).where(inArray(lotteryResults.drawId, draws.map((d) => d.id)));
  const byDraw = new Map<number, StoredResult[]>();
  for (const r of rows) byDraw.set(r.drawId, [...(byDraw.get(r.drawId) ?? []), { tier: r.tier, position: r.position, value: r.value }]);
  return draws.map((d) => ({ ...buildDrawView(code, d.drawKey, d.drawDate, d.details, byDraw.get(d.id) ?? [], tiers), archive: d.status === DRAW_STATUS.archive }));
}

export async function getDrawCount(code: GameCode, period?: { from: string; to: string }): Promise<number> {
  const ds = await drawScope(code);
  if (ds === null) return 0;
  const [row] = await getDb().select({ n: sql<number>`count(*)` }).from(lotteryDraws).where(inPeriod(ds, code, period));
  return Number(row?.n ?? 0);
}

/** Oldest and newest stored draw date for a game, or null when nothing is stored. */
export async function getDrawRange(code: GameCode): Promise<{ from: string; to: string } | null> {
  const ds = await drawScope(code);
  if (ds === null) return null;
  const [row] = await getDb()
    .select({ from: sql<string | null>`min(${lotteryDraws.drawDate})`, to: sql<string | null>`max(${lotteryDraws.drawDate})` })
    .from(lotteryDraws)
    .where(visible(ds, code));
  return row?.from && row?.to ? { from: String(row.from).slice(0, 10), to: String(row.to).slice(0, 10) } : null;
}

/** How many times each main number of a numbers game (TOTO, Magnum Life) was drawn, over every stored draw. */
export async function getNumberFrequency(code: GameCode): Promise<{ draws: number; counts: Map<number, number> }> {
  const ds = await drawScope(code);
  if (ds === null) return { draws: 0, counts: new Map() };
  const rows = await getDb()
    .select({ value: lotteryResults.value, n: sql<number>`count(*)` })
    .from(lotteryResults)
    .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
    .where(and(visible(ds, code), eq(lotteryResults.tier, "main")))
    .groupBy(lotteryResults.value);
  const counts = new Map<number, number>();
  for (const r of rows) counts.set(Number(r.value), Number(r.n));
  return { draws: await getDrawCount(code), counts };
}

export type PickRecord = { scored: number; avgMatched: number | null };

/** How our earlier locked lists did. Only lists already scored against an official result count. */
export async function getPickRecord(code: GameCode): Promise<PickRecord> {
  const gid = await gameIdOf(code);
  if (gid === null) return { scored: 0, avgMatched: null };
  const [row] = await getDb()
    .select({ n: sql<number>`count(${lotteryPickSets.matched})`, avg: sql<string | null>`avg(${lotteryPickSets.matched})` })
    .from(lotteryPickSets)
    .where(and(eq(lotteryPickSets.gameId, gid), isNotNull(lotteryPickSets.matched)));
  const scored = Number(row?.n ?? 0);
  return { scored, avgMatched: scored > 0 && row?.avg != null ? Number(row.avg) : null };
}

export type MethodRecord = { method: string; scored: number; avgMatched: number };

export async function getRecordByMethod(code: GameCode): Promise<MethodRecord[]> {
  const gid = await gameIdOf(code);
  if (gid === null) return [];
  const rows = await getDb()
    .select({ method: lotteryPickSets.method, n: sql<number>`count(${lotteryPickSets.matched})`, avg: sql<string | null>`avg(${lotteryPickSets.matched})` })
    .from(lotteryPickSets)
    .where(and(eq(lotteryPickSets.gameId, gid), isNotNull(lotteryPickSets.matched)))
    .groupBy(lotteryPickSets.method);
  return rows.filter((r) => r.avg != null).map((r) => ({ method: r.method, scored: Number(r.n), avgMatched: Number(r.avg) }));
}

function toPick(r: typeof lotteryPickSets.$inferSelect): PickView {
  return { id: r.id, targetDate: r.targetDate, method: r.method, numbers: parsePickNumbers(r.numbers), reason: r.reason, lockedAt: r.lockedAt, matched: r.matched };
}

/** Locked lists for draws on or after `fromDate` (YYYY-MM-DD), soonest first. */
export async function getUpcomingPicks(code: GameCode, fromDate: string, limit = 30): Promise<PickView[]> {
  const gid = await gameIdOf(code);
  if (gid === null) return [];
  const rows = await getDb()
    .select()
    .from(lotteryPickSets)
    .where(and(eq(lotteryPickSets.gameId, gid), gte(lotteryPickSets.targetDate, fromDate)))
    .orderBy(lotteryPickSets.targetDate, lotteryPickSets.id)
    .limit(limit);
  return rows.map(toPick);
}

/** Locked lists made for these draw dates, grouped by date. */
export async function getPicksForDates(code: GameCode, dates: string[]): Promise<Map<string, PickView[]>> {
  const out = new Map<string, PickView[]>();
  const gid = await gameIdOf(code);
  if (gid === null || dates.length === 0) return out;
  const rows = await getDb()
    .select()
    .from(lotteryPickSets)
    .where(and(eq(lotteryPickSets.gameId, gid), inArray(lotteryPickSets.targetDate, dates)))
    .orderBy(lotteryPickSets.id);
  for (const r of rows) out.set(r.targetDate, [...(out.get(r.targetDate) ?? []), toPick(r)]);
  return out;
}

/** Draw numbers and dates only, newest first. Used by the draw dropdown. */
export async function getDrawList(code: GameCode, since?: string): Promise<Array<{ drawKey: string; drawDate: string }>> {
  const ds = await drawScope(code);
  if (ds === null) return [];
  return getDb()
    .select({ drawKey: lotteryDraws.drawKey, drawDate: lotteryDraws.drawDate })
    .from(lotteryDraws)
    .where(since === undefined ? visible(ds, code) : and(visible(ds, code), gte(lotteryDraws.drawDate, since)))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id));
}

/** One stored draw by its key (draw number, or the date for Thailand). Null when there is none. */
export async function getDrawByKey(code: GameCode, key: string, tiers?: string[]): Promise<DrawView | null> {
  const ds = await drawScope(code);
  if (ds === null) return null;
  const db = getDb();
  const [d] = await db.select().from(lotteryDraws).where(and(visible(ds, code), eq(lotteryDraws.drawKey, key)));
  if (!d) return null;
  const rows = await db.select().from(lotteryResults).where(eq(lotteryResults.drawId, d.id));
  return { ...buildDrawView(code, d.drawKey, d.drawDate, d.details, rows.map((r) => ({ tier: r.tier, position: r.position, value: r.value })), tiers), archive: d.status === DRAW_STATUS.archive };
}

/** Archive draws counted in pages right now: 0 while the game's archive switch is off. */
export async function getArchiveCount(code: GameCode): Promise<number> {
  const ds = await drawScope(code);
  if (ds === null || !ds.statuses.includes(DRAW_STATUS.archive)) return 0;
  const [row] = await getDb().select({ n: sql<number>`count(*)` }).from(lotteryDraws).where(and(eq(lotteryDraws.gameId, ds.gid), eq(lotteryDraws.status, DRAW_STATUS.archive)));
  return Number(row?.n ?? 0);
}

/** The key of the draw held on a date (YYYY-MM-DD), or null. */
export async function getDrawKeyByDate(code: GameCode, date: string): Promise<string | null> {
  const ds = await drawScope(code);
  if (ds === null) return null;
  const [row] = await getDb()
    .select({ drawKey: lotteryDraws.drawKey })
    .from(lotteryDraws)
    .where(and(visible(ds, code), eq(lotteryDraws.drawDate, date)))
    .limit(1);
  return row?.drawKey ?? null;
}

/** Keys of the draw just before and just after a draw date, for the older / newer buttons. */
export async function getNeighbourKeys(code: GameCode, drawDate: string): Promise<{ older: string | null; newer: string | null }> {
  const ds = await drawScope(code);
  if (ds === null) return { older: null, newer: null };
  const db = getDb();
  const [older] = await db.select({ k: lotteryDraws.drawKey }).from(lotteryDraws).where(and(visible(ds, code), lt(lotteryDraws.drawDate, drawDate))).orderBy(desc(lotteryDraws.drawDate)).limit(1);
  const [newer] = await db.select({ k: lotteryDraws.drawKey }).from(lotteryDraws).where(and(visible(ds, code), gt(lotteryDraws.drawDate, drawDate))).orderBy(asc(lotteryDraws.drawDate)).limit(1);
  return { older: older?.k ?? null, newer: newer?.k ?? null };
}

export type NumberHit = { drawKey: string; drawDate: string; tier: string; value: string };
export type NumberSearch = { draws: number; prizes: number; hits: NumberHit[] };

/** Every prize a 4-digit number has won, newest first, with the draw and prize counts needed for the chance note. `period` limits all of it to draws between two dates (inclusive). */
export async function searchFourD(code: GameCode, values: string[], period?: { from: string; to: string }): Promise<NumberSearch | null> {
  const ds = await drawScope(code);
  if (ds === null) return null;
  const db = getDb();
  const scope = period ? and(visible(ds, code), gte(lotteryDraws.drawDate, period.from), lte(lotteryDraws.drawDate, period.to)) : visible(ds, code);
  const hits = await db
    .select({ drawKey: lotteryDraws.drawKey, drawDate: lotteryDraws.drawDate, tier: lotteryResults.tier, value: lotteryResults.value })
    .from(lotteryResults)
    .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
    .where(and(scope, inArray(lotteryResults.value, values)))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id));
  const [p] = await db
    .select({ n: sql<number>`count(*)` })
    .from(lotteryResults)
    .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
    .where(scope);
  const [d] = await db.select({ n: sql<number>`count(*)` }).from(lotteryDraws).where(scope);
  return { draws: Number(d?.n ?? 0), prizes: Number(p?.n ?? 0), hits };
}

/** Every stored draw of a gold game with its 6-digit number (and golden number for 4D Jackpot Gold), newest first. Draws missing a first, second or third prize are left out. */
export async function getGoldDraws(code: GoldGameCode, period?: { from: string; to: string }): Promise<GoldDrawNumbers[] | null> {
  const ds = await drawScope(code);
  if (ds === null) return null;
  const rows = await getDb()
    .select({ id: lotteryDraws.id, drawKey: lotteryDraws.drawKey, drawDate: lotteryDraws.drawDate, tier: lotteryResults.tier, value: lotteryResults.value })
    .from(lotteryResults)
    .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
    .where(and(inPeriod(ds, code, period), inArray(lotteryResults.tier, ["first", "second", "third"])))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id));
  const byDraw = new Map<number, { drawKey: string; drawDate: string; prizes: Record<string, string> }>();
  for (const r of rows) {
    const d = byDraw.get(r.id) ?? { drawKey: r.drawKey, drawDate: String(r.drawDate).slice(0, 10), prizes: {} };
    d.prizes[r.tier] = r.value;
    byDraw.set(r.id, d);
  }
  const out: GoldDrawNumbers[] = [];
  for (const d of byDraw.values()) {
    const number = mgoldNumber(d.prizes.first ?? "", d.prizes.second ?? "", d.prizes.third ?? "");
    if (number === null) continue;
    out.push({ drawKey: d.drawKey, drawDate: d.drawDate, number, golden: code === "my_magnum_jackpot_gold" ? goldenNumber(d.prizes.first ?? "") : null });
  }
  return out;
}

export type GameHit = { drawKey: string; drawDate: string; tier: string; value: string; archive?: boolean };
export type PartialHit = { drawKey: string; drawDate: string; matched: number; value: string };
export type GroupHit = { drawKey: string; drawDate: string; group: number; value: string; additional: string };
export type GameSearch = { draws: number; hits: GameHit[]; partial?: PartialHit[]; groups?: GroupHit[] };

/** Draws whose main numbers include every chosen number (two-digit strings). Newest first. For TOTO with six chosen numbers, `groups` lists every draw that would have paid a prize. */
export async function searchNumbers(code: GameCode, values: string[], period?: { from: string; to: string }, additional?: string): Promise<GameSearch | null> {
  const ds = await drawScope(code);
  const rule = numberGame(code);
  if (ds === null || rule === undefined) return null;
  const db = getDb();
  const rows = await db
    .select({ id: lotteryDraws.id, drawKey: lotteryDraws.drawKey, drawDate: lotteryDraws.drawDate, tier: lotteryResults.tier, value: lotteryResults.value })
    .from(lotteryResults)
    .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
    .where(and(visible(ds, code), inArray(lotteryResults.tier, rule.bonus === 1 ? ["main", rule.bonusTier] : ["main"]), ...(period ? [gte(lotteryDraws.drawDate, period.from), lte(lotteryDraws.drawDate, period.to)] : [])))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id));
  const byDraw = new Map<number, { drawKey: string; drawDate: string; values: string[]; extra: string }>();
  for (const r of rows) {
    const d = byDraw.get(r.id) ?? { drawKey: r.drawKey, drawDate: r.drawDate, values: [], extra: "" };
    if (r.tier !== "main") d.extra = r.value;
    else d.values.push(r.value);
    byDraw.set(r.id, d);
  }
  const hits: GameHit[] = [];
  const partial: PartialHit[] = [];
  const groups: GroupHit[] = [];
  for (const d of byDraw.values()) {
    if (additional && d.extra !== additional) continue;
    const matched = values.filter((v) => d.values.includes(v)).length;
    const shown = [...d.values].sort().join(" ");
    if (matched === values.length) hits.push({ drawKey: d.drawKey, drawDate: d.drawDate, tier: "main", value: shown });
    else if (matched >= 2) partial.push({ drawKey: d.drawKey, drawDate: d.drawDate, matched, value: shown });
    if (code === "sg_toto" && values.length === 6) {
      const group = totoGroup(matched, values.includes(d.extra));
      if (group > 0) groups.push({ drawKey: d.drawKey, drawDate: d.drawDate, group, value: shown, additional: d.extra });
    }
  }
  return { draws: byDraw.size, hits, partial, groups };
}

/** Every Thai prize a number of 2, 3 or 6 digits has won, newest first. */
export async function searchThai(digits: string): Promise<GameSearch | null> {
  const ds = await drawScope("th_glo");
  const spec = thaiTiersFor(digits.length);
  if (ds === null || !spec) return null;
  const db = getDb();
  const rows = await db
    .select({ drawKey: lotteryDraws.drawKey, drawDate: lotteryDraws.drawDate, tier: lotteryResults.tier, value: lotteryResults.value, status: lotteryDraws.status })
    .from(lotteryResults)
    .innerJoin(lotteryDraws, eq(lotteryResults.drawId, lotteryDraws.id))
    .where(and(visible(ds, "th_glo"), inArray(lotteryResults.tier, spec.tiers), eq(lotteryResults.value, digits)))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id));
  const hits: GameHit[] = rows.map(({ status, ...h }) => ({ ...h, archive: status === DRAW_STATUS.archive }));
  return { draws: await getDrawCount("th_glo"), hits };
}

/** The newest stored draws (key and date only), for the daily data check. */
export async function getFreshnessRows(code: GameCode, limit = 60): Promise<{ drawKey: string; drawDate: string }[]> {
  const ds = await drawScope(code);
  if (ds === null) return [];
  return getDb()
    .select({ drawKey: lotteryDraws.drawKey, drawDate: lotteryDraws.drawDate })
    .from(lotteryDraws)
    .where(visible(ds, code))
    .orderBy(desc(lotteryDraws.drawDate), desc(lotteryDraws.id))
    .limit(limit);
}

export type ExportDraw = { drawKey: string; drawDate: string; details: string; results: { tier: string; position: number; value: string; prizeAmount: string | null }[] };

/** Stored draws, oldest first, with every prize number, for the CSV export. Read in chunks. */
export async function getDrawsForExport(code: GameCode, offset: number, limit: number, set: "official" | "archive" = "official"): Promise<ExportDraw[]> {
  const gid = await gameIdOf(code);
  if (gid === null) return [];
  const db = getDb();
  const draws = await db.select().from(lotteryDraws).where(and(eq(lotteryDraws.gameId, gid), eq(lotteryDraws.status, set === "archive" ? DRAW_STATUS.archive : DRAW_STATUS.official))).orderBy(asc(lotteryDraws.drawDate), asc(lotteryDraws.id)).limit(limit).offset(offset);
  if (draws.length === 0) return [];
  const rows = await db.select().from(lotteryResults).where(inArray(lotteryResults.drawId, draws.map((d) => d.id)));
  const byDraw = new Map<number, ExportDraw["results"]>();
  for (const r of rows) byDraw.set(r.drawId, [...(byDraw.get(r.drawId) ?? []), { tier: r.tier, position: r.position, value: r.value, prizeAmount: r.prizeAmount }]);
  return draws.map((d) => ({ drawKey: d.drawKey, drawDate: String(d.drawDate).slice(0, 10), details: d.details, results: (byDraw.get(d.id) ?? []).sort((a, b) => (a.tier === b.tier ? a.position - b.position : 0)) }));
}
