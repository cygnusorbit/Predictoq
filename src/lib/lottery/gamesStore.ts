import { randomInt } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { gameBotEntries, gameBots, gameEntries, gameProfiles, lotteryDraws, lotteryGames, lotteryResults, users } from "@/lib/db/schema";
import { DRAW_STATUS } from "@/lib/lottery/countries";
import {
  BOT_WINDOW, HOUSE_BOTS, HOUSE_USER, NUMBERS_PER_ENTRY, botPicks, cleanLeagueName, earnedBadges, isBotStrategy, isCallGame, openDrawDates, parseCalledNumbers,
  parseDigitCalls, scoreDigitCalls, scoreNumbers, seasonOf, weekStartOf, cutoffInstant,
  type BadgeId, type BotStrategy, type DrawTiers,
} from "@/lib/lottery/predict";
import type { RandomInt } from "@/lib/lottery/play";
import { getRecentDraws } from "@/lib/lottery/read";
import { PAGE_TIERS } from "@/lib/lottery/view";
import { getSettingValues } from "@/lib/settings";
import { toDbTime } from "@/lib/time";

export type EntryKind = "next_draw" | "digit";
type Game = string;

const cryptoInt: RandomInt = (max) => randomInt(max);

export async function loadCutoff(): Promise<string> {
  return (await getSettingValues())["lottery.gamesCutoff"] ?? "18:00";
}

async function gameId(code: Game): Promise<number | null> {
  const [g] = await getDb().select({ id: lotteryGames.id }).from(lotteryGames).where(eq(lotteryGames.code, code));
  return g?.id ?? null;
}

/** Stored draws (any status) on these dates: a date with a stored draw never takes calls. */
async function storedDates(code: Game, dates: string[]): Promise<Set<string>> {
  const id = await gameId(code);
  if (id === null || dates.length === 0) return new Set();
  const rows = await getDb().select({ d: lotteryDraws.drawDate }).from(lotteryDraws).where(and(eq(lotteryDraws.gameId, id), inArray(lotteryDraws.drawDate, dates)));
  return new Set(rows.map((r) => r.d));
}

export type OfficialDraw = { drawKey: string; tiers: DrawTiers };

/** Official (verified) draws on these dates, with every prize number. Only these ever score a call. */
export async function officialDraws(code: Game, dates: string[]): Promise<Map<string, OfficialDraw>> {
  const out = new Map<string, OfficialDraw>();
  const id = await gameId(code);
  if (id === null || dates.length === 0) return out;
  const db = getDb();
  const draws = await db.select().from(lotteryDraws).where(and(eq(lotteryDraws.gameId, id), eq(lotteryDraws.status, DRAW_STATUS.official), inArray(lotteryDraws.drawDate, dates)));
  if (draws.length === 0) return out;
  const rows = await db.select().from(lotteryResults).where(inArray(lotteryResults.drawId, draws.map((d) => d.id)));
  for (const d of draws) {
    const tiers: DrawTiers = {};
    for (const r of rows) if (r.drawId === d.id) (tiers[r.tier] ??= []).push(r.value);
    out.set(d.drawDate, { drawKey: d.drawKey, tiers });
  }
  return out;
}

/** Every prize number of the newest draws, newest first: what the bots look at. */
async function history(code: Game): Promise<string[][]> {
  const draws = await getRecentDraws(code as never, BOT_WINDOW, PAGE_TIERS[code as keyof typeof PAGE_TIERS]);
  return draws.map((d) => d.tiers.flatMap((t) => t.values));
}

/**
 * The one draw that takes calls now: the first draw day before its cut-off whose result is not stored yet. Everything (the page,
 * locking a call, locking the bots) uses this, so they can never disagree about which draw is open.
 */
export async function nextOpenDate(game: Game, now: Date, cutoff: string): Promise<string | null> {
  const dates = openDrawDates(now, 3, cutoff);
  const stored = await storedDates(game, dates);
  return dates.find((d) => !stored.has(d)) ?? null;
}

const isDuplicate = (e: unknown): boolean => {
  const text = `${e instanceof Error ? e.message : ""} ${(e as { cause?: { code?: string; message?: string } })?.cause?.code ?? ""} ${(e as { cause?: { message?: string } })?.cause?.message ?? ""}`;
  return /ER_DUP_ENTRY|Duplicate entry/i.test(text);
};

// ---- Locking a member's call ----------------------------------------------------------------------------------------

export type LockResult = { ok: true } | { ok: false; error: "bad-game" | "invalid" | "closed" | "already" };

/** Locks a member's call for one draw. Refused after the cut-off, for a draw whose result is stored, and for a second call. Never edited. */
export async function lockEntry(opts: { userId: number; game: Game; kind: EntryKind; drawDate: string; calls: unknown; now?: Date }): Promise<LockResult> {
  if (!isCallGame(opts.game)) return { ok: false, error: "bad-game" };
  const parsed = opts.kind === "next_draw" ? parseCalledNumbers(opts.calls) : parseDigitCalls(opts.calls) && (opts.calls as string[]);
  if (!parsed) return { ok: false, error: "invalid" };
  const now = opts.now ?? new Date();
  if ((await nextOpenDate(opts.game, now, await loadCutoff())) !== opts.drawDate) return { ok: false, error: "closed" };
  const db = getDb();
  const [have] = await db
    .select({ id: gameEntries.id })
    .from(gameEntries)
    .where(and(eq(gameEntries.userId, opts.userId), eq(gameEntries.game, opts.game), eq(gameEntries.kind, opts.kind), eq(gameEntries.drawDate, opts.drawDate)));
  if (have) return { ok: false, error: "already" };
  try {
    await db.insert(gameEntries).values({ userId: opts.userId, game: opts.game, kind: opts.kind, drawDate: opts.drawDate, calls: (parsed as string[]).join(" "), lockedAt: toDbTime(now.toISOString()) });
  } catch (e) {
    if (isDuplicate(e)) return { ok: false, error: "already" };
    throw e;
  }
  // The two house bots lock for this draw too, so the result can be shown next to the member's. Before the cut-off, like the member.
  if (opts.kind === "next_draw") {
    try {
      await lockBotEntries({ game: opts.game, now, houseOnly: true });
    } catch {
      // The daily job locks them if this fails; the member's call is already saved.
    }
  }
  return { ok: true };
}

// ---- Bots ---------------------------------------------------------------------------------------------------------------

/** The two house bots (Random Bot, Data Bot), made when first needed. */
export async function ensureHouseBots(game: Game, now: Date = new Date()): Promise<void> {
  const db = getDb();
  const have = await db.select().from(gameBots).where(and(eq(gameBots.userId, HOUSE_USER), eq(gameBots.game, game)));
  for (const b of HOUSE_BOTS) {
    if (have.some((h) => h.strategy === b.strategy)) continue;
    await db.insert(gameBots).values({ userId: HOUSE_USER, game, name: b.name, strategy: b.strategy, active: 1, createdAt: toDbTime(now.toISOString()) });
  }
}

export type CreateBotResult = { ok: true; id: number } | { ok: false; error: "bad-game" | "limit" | "name" | "strategy" | "param" };

export async function createBot(opts: { userId: number; game: Game; name: string; strategy: string; param?: string | null; now?: Date; rnd?: RandomInt }): Promise<CreateBotResult> {
  if (!isCallGame(opts.game)) return { ok: false, error: "bad-game" };
  const name = cleanLeagueName(opts.name);
  if (!name) return { ok: false, error: "name" };
  if (!isBotStrategy(opts.strategy)) return { ok: false, error: "strategy" };
  if (opts.strategy === "birthday" && !/^\d{4}$/.test(opts.param ?? "")) return { ok: false, error: "param" };
  const db = getDb();
  const max = Number((await getSettingValues())["lottery.gamesBots"] ?? "3");
  const mine = await db.select({ id: gameBots.id }).from(gameBots).where(and(eq(gameBots.userId, opts.userId), eq(gameBots.game, opts.game)));
  if (mine.length >= max) return { ok: false, error: "limit" };
  const now = opts.now ?? new Date();
  const [res] = await db.insert(gameBots).values({ userId: opts.userId, game: opts.game, name, strategy: opts.strategy, param: opts.strategy === "birthday" ? opts.param ?? null : null, active: 1, createdAt: toDbTime(now.toISOString()) });
  await lockBotEntries({ game: opts.game, now, rnd: opts.rnd, botId: res.insertId });
  return { ok: true, id: res.insertId };
}

export async function setBotActive(userId: number, botId: number, active: boolean): Promise<boolean> {
  const [r] = await getDb().update(gameBots).set({ active: active ? 1 : 0 }).where(and(eq(gameBots.id, botId), eq(gameBots.userId, userId)));
  return r.affectedRows > 0;
}

export async function deleteBot(userId: number, botId: number): Promise<boolean> {
  const db = getDb();
  const [own] = await db.select({ id: gameBots.id }).from(gameBots).where(and(eq(gameBots.id, botId), eq(gameBots.userId, userId)));
  if (!own) return false;
  await db.delete(gameBotEntries).where(eq(gameBotEntries.botId, botId));
  await db.delete(gameBots).where(eq(gameBots.id, botId));
  return true;
}

/** Locks the next open draw for every active bot (or one bot) that has no numbers for it yet. A locked bot entry is never changed. */
export async function lockBotEntries(opts: { game: Game; now?: Date; rnd?: RandomInt; botId?: number; houseOnly?: boolean }): Promise<{ date: string | null; locked: number }> {
  const now = opts.now ?? new Date();
  const date = await nextOpenDate(opts.game, now, await loadCutoff());
  if (!date) return { date: null, locked: 0 };
  await ensureHouseBots(opts.game, now);
  const db = getDb();
  const bots = await db
    .select()
    .from(gameBots)
    .where(and(eq(gameBots.game, opts.game), eq(gameBots.active, 1), ...(opts.botId !== undefined ? [eq(gameBots.id, opts.botId)] : []), ...(opts.houseOnly ? [eq(gameBots.userId, HOUSE_USER)] : [])));
  if (bots.length === 0) return { date, locked: 0 };
  const done = new Set((await db.select({ b: gameBotEntries.botId }).from(gameBotEntries).where(and(eq(gameBotEntries.drawDate, date), inArray(gameBotEntries.botId, bots.map((b) => b.id))))).map((r) => r.b));
  const past = await history(opts.game);
  let locked = 0;
  for (const b of bots) {
    if (done.has(b.id) || !isBotStrategy(b.strategy)) continue;
    const numbers = botPicks(b.strategy as BotStrategy, past, NUMBERS_PER_ENTRY, opts.rnd ?? cryptoInt, b.param);
    try {
      await db.insert(gameBotEntries).values({ botId: b.id, drawDate: date, numbers: numbers.join(" "), lockedAt: toDbTime(now.toISOString()) });
      locked++;
    } catch (e) {
      if (!isDuplicate(e)) throw e;
    }
  }
  return { date, locked };
}

// ---- Scoring (daily job) -----------------------------------------------------------------------------------------------

/** Scores every open call and bot entry whose official result is now stored. Returns how many were scored. */
export async function scoreGames(game: Game, now: Date = new Date()): Promise<number> {
  const db = getDb();
  const stamp = toDbTime(now.toISOString());
  const open = await db.select().from(gameEntries).where(and(eq(gameEntries.game, game), isNull(gameEntries.scoredAt)));
  const openBots = await db
    .select({ e: gameBotEntries })
    .from(gameBotEntries)
    .innerJoin(gameBots, eq(gameBots.id, gameBotEntries.botId))
    .where(and(eq(gameBots.game, game), isNull(gameBotEntries.scoredAt)));
  const dates = [...new Set([...open.map((e) => e.drawDate), ...openBots.map((b) => b.e.drawDate)])];
  const drawn = await officialDraws(game, dates);
  let scored = 0;
  for (const e of open) {
    const draw = drawn.get(e.drawDate);
    if (!draw) continue;
    const calls = e.calls.split(" ");
    if (e.kind === "next_draw") {
      const s = scoreNumbers(calls, draw.tiers);
      await db.update(gameEntries).set({ points: s.points, detail: JSON.stringify({ hits: s.hits }), scoredAt: stamp }).where(eq(gameEntries.id, e.id));
    } else {
      const parsed = parseDigitCalls(calls);
      const first = draw.tiers.first?.[0];
      if (!parsed || !first) continue;
      const s = scoreDigitCalls(parsed, first);
      await db.update(gameEntries).set({ points: s.points, detail: JSON.stringify({ results: s.results }), scoredAt: stamp }).where(eq(gameEntries.id, e.id));
    }
    scored++;
  }
  for (const { e } of openBots) {
    const draw = drawn.get(e.drawDate);
    if (!draw) continue;
    await db.update(gameBotEntries).set({ points: scoreNumbers(e.numbers.split(" "), draw.tiers).points, scoredAt: stamp }).where(eq(gameBotEntries.id, e.id));
    scored++;
  }
  return scored;
}

// ---- Reads for the pages -----------------------------------------------------------------------------------------------

export type EntryView = {
  id: number;
  kind: EntryKind;
  drawDate: string;
  calls: string[];
  points: number | null;
  detail: { hits?: Array<{ number: string; tier: string }>; results?: Array<{ call: string; right: boolean; points: number }> } | null;
  drawKey: string | null;
  /** House bots' points for the same draw (Call the Next Draw only). */
  randomPoints: number | null;
  dataPoints: number | null;
  randomNumbers: string[];
  dataNumbers: string[];
};

export type OpenView = { date: string; cutoffAt: string; next: EntryView | null; digit: EntryView | null } | null;

function parseDetail(text: string | null): EntryView["detail"] {
  if (!text) return null;
  try {
    return JSON.parse(text) as EntryView["detail"];
  } catch {
    return null;
  }
}

/** A member's calls: the draw that takes calls now, and the newest entries. */
export async function getMyCalls(userId: number, game: Game, now: Date = new Date(), limit = 40): Promise<{ open: OpenView; entries: EntryView[]; all: EntryView[] }> {
  const db = getDb();
  const cutoff = await loadCutoff();
  const date = await nextOpenDate(game, now, cutoff);
  const rows = await db.select().from(gameEntries).where(and(eq(gameEntries.userId, userId), eq(gameEntries.game, game))).orderBy(desc(gameEntries.drawDate), desc(gameEntries.id)).limit(limit + 2);
  const dates = [...new Set(rows.map((r) => r.drawDate))];
  const keys = await officialDraws(game, dates);
  const house = await houseEntries(game, dates);
  const view = (r: (typeof rows)[number]): EntryView => {
    const h = house.get(r.drawDate);
    return {
      id: r.id, kind: r.kind as EntryKind, drawDate: r.drawDate, calls: r.calls.split(" "), points: r.points, detail: parseDetail(r.detail), drawKey: keys.get(r.drawDate)?.drawKey ?? null,
      randomPoints: r.kind === "next_draw" ? h?.random?.points ?? null : null, dataPoints: r.kind === "next_draw" ? h?.data?.points ?? null : null,
      randomNumbers: h?.random?.numbers ?? [], dataNumbers: h?.data?.numbers ?? [],
    };
  };
  const all = rows.map(view);
  const open: OpenView = date
    ? { date, cutoffAt: cutoffInstant(date, cutoff).toISOString(), next: all.find((e) => e.drawDate === date && e.kind === "next_draw") ?? null, digit: all.find((e) => e.drawDate === date && e.kind === "digit") ?? null }
    : null;
  // `entries`: results and calls waiting for a result. `all` also holds the locked calls of the draw taking calls now.
  return { open, entries: all.filter((e) => e.points !== null || e.drawDate !== date).slice(0, limit), all: all.slice(0, limit) };
}

type HouseEntry = { numbers: string[]; points: number | null };

/** House bot numbers and points by draw date. House numbers of a draw that takes calls are never shown before it is scored. */
async function houseEntries(game: Game, dates: string[]): Promise<Map<string, { random?: HouseEntry; data?: HouseEntry }>> {
  const out = new Map<string, { random?: HouseEntry; data?: HouseEntry }>();
  if (dates.length === 0) return out;
  const db = getDb();
  const bots = await db.select().from(gameBots).where(and(eq(gameBots.userId, HOUSE_USER), eq(gameBots.game, game)));
  if (bots.length === 0) return out;
  const rows = await db.select().from(gameBotEntries).where(and(inArray(gameBotEntries.botId, bots.map((b) => b.id)), inArray(gameBotEntries.drawDate, dates)));
  for (const r of rows) {
    const bot = bots.find((b) => b.id === r.botId);
    if (!bot || r.points === null) continue;
    const slot = out.get(r.drawDate) ?? {};
    slot[bot.strategy === "random" ? "random" : "data"] = { numbers: r.numbers.split(" "), points: r.points };
    out.set(r.drawDate, slot);
  }
  return out;
}

export type BotView = {
  id: number;
  name: string;
  strategy: string;
  param: string | null;
  active: boolean;
  house: boolean;
  seasonPoints: number;
  seasonDraws: number;
  last: { date: string; numbers: string[]; points: number | null } | null;
};

/** A member's bots and the house bots, with their season totals. Numbers of an unscored draw are shown only to the bot's owner. */
export async function getBotLab(userId: number, game: Game, now: Date = new Date()): Promise<{ season: string; bots: BotView[] }> {
  const db = getDb();
  await ensureHouseBots(game, now);
  const season = seasonOf(new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10));
  const bots = await db.select().from(gameBots).where(and(eq(gameBots.game, game), inArray(gameBots.userId, [userId, HOUSE_USER]))).orderBy(asc(gameBots.userId), asc(gameBots.id));
  const rows = bots.length === 0 ? [] : await db.select().from(gameBotEntries).where(and(inArray(gameBotEntries.botId, bots.map((b) => b.id)), gte(gameBotEntries.drawDate, `${season}-01-01`), lte(gameBotEntries.drawDate, `${season}-12-31`))).orderBy(desc(gameBotEntries.drawDate));
  const out: BotView[] = bots.map((b) => {
    const own = rows.filter((r) => r.botId === b.id);
    const scored = own.filter((r) => r.points !== null);
    const last = own[0];
    const showLast = last && (b.userId === userId || last.points !== null);
    return {
      id: b.id, name: b.name, strategy: b.strategy, param: b.param, active: b.active === 1, house: b.userId === HOUSE_USER,
      seasonPoints: scored.reduce((s, r) => s + (r.points ?? 0), 0), seasonDraws: scored.length,
      last: showLast && last ? { date: last.drawDate, numbers: last.numbers.split(" "), points: last.points } : null,
    };
  });
  return { season, bots: out };
}

// ---- League, profile, badges ------------------------------------------------------------------------------------------

export type LeagueRow = { name: string; points: number; entries: number };
export type LeagueView = { weekStart: string | null; week: LeagueRow[]; season: string; seasonRows: LeagueRow[] };

/** Weekly and season tables. Only members who switched the league on, with a valid name, appear. */
export async function getLeague(game: Game, now: Date = new Date(), top = 20): Promise<LeagueView> {
  const db = getDb();
  const season = seasonOf(new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10));
  const rows = await db
    .select({ userId: gameEntries.userId, date: gameEntries.drawDate, points: gameEntries.points, name: gameProfiles.displayName })
    .from(gameEntries)
    .innerJoin(gameProfiles, eq(gameProfiles.userId, gameEntries.userId))
    .innerJoin(users, eq(users.id, gameEntries.userId))
    .where(and(eq(gameEntries.game, game), eq(gameProfiles.showInLeague, 1), eq(users.status, "active"), gte(gameEntries.drawDate, `${season}-01-01`), lte(gameEntries.drawDate, `${season}-12-31`)));
  const scored = rows.filter((r) => r.points !== null && r.name && cleanLeagueName(r.name));
  const table = (list: typeof scored): LeagueRow[] => {
    const by = new Map<number, LeagueRow>();
    for (const r of list) {
      const row = by.get(r.userId) ?? { name: r.name!, points: 0, entries: 0 };
      row.points += r.points ?? 0;
      row.entries += 1;
      by.set(r.userId, row);
    }
    return [...by.values()].sort((a, b) => b.points - a.points || b.entries - a.entries || a.name.localeCompare(b.name)).slice(0, top);
  };
  const latest = scored.map((r) => r.date).sort().at(-1) ?? null;
  const weekStart = latest ? weekStartOf(latest) : null;
  return { weekStart, week: weekStart ? table(scored.filter((r) => weekStartOf(r.date) === weekStart)) : [], season, seasonRows: table(scored) };
}

export type ProfileView = { displayName: string; show: boolean };

export async function getProfile(userId: number): Promise<ProfileView> {
  const [p] = await getDb().select().from(gameProfiles).where(eq(gameProfiles.userId, userId));
  return { displayName: p?.displayName ?? "", show: p?.showInLeague === 1 };
}

export type SaveProfileResult = { ok: true } | { ok: false; error: "name" };

/** Saves the league name and the opt-in. Showing needs a valid name; hiding keeps whatever was typed. */
export async function saveProfile(userId: number, displayName: string, show: boolean): Promise<SaveProfileResult> {
  const clean = cleanLeagueName(displayName);
  if (show && !clean) return { ok: false, error: "name" };
  await getDb()
    .insert(gameProfiles)
    .values({ userId, displayName: clean, showInLeague: show ? 1 : 0 })
    .onDuplicateKeyUpdate({ set: { ...(clean ? { displayName: clean } : {}), showInLeague: show ? 1 : 0 } });
  return { ok: true };
}

/** Badges a member has earned, worked out from the stored entries every time. */
export async function getBadges(userId: number, game: Game): Promise<BadgeId[]> {
  const db = getDb();
  const rows = await db.select().from(gameEntries).where(and(eq(gameEntries.userId, userId), eq(gameEntries.game, game)));
  const scored = rows.filter((r) => r.scoredAt !== null && r.points !== null);
  const house = await houseEntries(game, [...new Set(scored.map((r) => r.drawDate))]);
  return earnedBadges({
    next: scored.filter((r) => r.kind === "next_draw").map((r) => ({ date: r.drawDate, points: r.points ?? 0, hits: parseDetail(r.detail)?.hits?.length ?? 0, randomPoints: house.get(r.drawDate)?.random?.points ?? null })),
    digits: scored.filter((r) => r.kind === "digit").map((r) => {
      const results = parseDetail(r.detail)?.results ?? [];
      return { date: r.drawDate, right: results.filter((x) => x.right).length, total: results.length };
    }),
  });
}
