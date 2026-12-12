import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import type { DrawInput } from "@/lib/lottery/normalize";
import { addLotteryDraws } from "@/lib/lottery/store";
import { createBot, deleteBot, getBadges, getBotLab, getLeague, getMyCalls, lockBotEntries, lockEntry, saveProfile, scoreGames } from "@/lib/lottery/gamesStore";
import { prepareTestDb } from "@/test/db";

const GAME = "sg_4d";
const OPEN = new Date("2026-12-12T07:00:00Z"); // Saturday 15:00 in Singapore: the 12 Dec draw is open
const CLOSED = new Date("2026-12-12T11:00:00Z"); // 19:00: calls for 12 Dec are closed, 13 Dec is next
const counter = (): ((max: number) => number) => {
  let i = 0;
  return (max) => (i++ * 7919 + 13) % max;
};

/** A 4D draw: first, second, third, ten starter and ten consolation numbers. `base` makes them different from other draws. */
function fourD(date: string, key: string, base: number, first?: string): DrawInput {
  const n = (i: number): string => String((base + i * 37) % 10000).padStart(4, "0");
  const results = [
    { tier: "first", position: 1, value: first ?? n(0), prizeAmount: null },
    { tier: "second", position: 1, value: n(1), prizeAmount: null },
    { tier: "third", position: 1, value: n(2), prizeAmount: null },
    ...Array.from({ length: 10 }, (_, i) => ({ tier: "starter", position: i + 1, value: n(3 + i), prizeAmount: null })),
    ...Array.from({ length: 10 }, (_, i) => ({ tier: "consolation", position: i + 1, value: n(13 + i), prizeAmount: null })),
  ];
  return { gameCode: GAME, drawKey: key, drawDate: date, details: {}, results };
}

async function member(name: string): Promise<number> {
  const [res] = await getDb().insert(users).values({ name, role: "customer", status: "active", createdAt: "2026-01-01 00:00:00" });
  return res.insertId;
}

beforeAll(prepareTestDb);
afterAll(closeDb);
beforeEach(async () => {
  const db = getDb();
  for (const t of ["game_bot_entries", "game_bots", "game_entries", "game_profiles", "lottery_results", "lottery_draws", "settings"]) await db.execute(sql.raw(`DELETE FROM ${t}`));
  await db.execute(sql.raw(`DELETE FROM users WHERE name LIKE 'gt-%'`));
  await addLotteryDraws([fourD("2026-12-02", "5560", 1000), fourD("2026-12-05", "5561", 2000), fourD("2026-12-06", "5562", 3000)]);
});

const five = ["1111", "2222", "3333", "4444", "5555"];

describe("locking a call", () => {
  it("locks once, never twice, and keeps the numbers", async () => {
    const u = await member("gt-a");
    expect(await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: five, now: OPEN })).toEqual({ ok: true });
    expect(await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: ["0000", "0001", "0002", "0003", "0004"], now: OPEN })).toEqual({ ok: false, error: "already" });
    const mine = await getMyCalls(u, GAME, OPEN);
    expect(mine.open?.next?.calls).toEqual(five);
    expect(mine.open?.date).toBe("2026-12-12");
  });
  it("refuses bad input, other games, draws that are not open and anything after the cut-off", async () => {
    const u = await member("gt-b");
    const base = { userId: u, kind: "next_draw" as const, now: OPEN };
    expect(await lockEntry({ ...base, game: GAME, drawDate: "2026-12-12", calls: ["1111", "1111", "3333", "4444", "5555"] })).toEqual({ ok: false, error: "invalid" });
    expect(await lockEntry({ ...base, game: "sg_toto", drawDate: "2026-12-12", calls: five })).toEqual({ ok: false, error: "bad-game" });
    expect(await lockEntry({ ...base, game: GAME, drawDate: "2026-12-16", calls: five })).toEqual({ ok: false, error: "closed" });
    expect(await lockEntry({ ...base, game: GAME, drawDate: "2026-12-11", calls: five })).toEqual({ ok: false, error: "closed" });
    expect(await lockEntry({ ...base, now: CLOSED, game: GAME, drawDate: "2026-12-12", calls: five })).toEqual({ ok: false, error: "closed" });
    expect(await lockEntry({ ...base, now: CLOSED, game: GAME, drawDate: "2026-12-13", calls: five })).toEqual({ ok: true });
  });
  it("refuses a draw whose result is already stored, even before the cut-off", async () => {
    const u = await member("gt-c");
    await addLotteryDraws([fourD("2026-12-12", "5563", 4000)]);
    expect(await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: five, now: OPEN })).toEqual({ ok: false, error: "closed" });
  });
  it("moves on to the next draw when the open draw's result is already stored", async () => {
    const u = await member("gt-c2");
    await addLotteryDraws([fourD("2026-12-12", "5563", 4000)]);
    expect((await getMyCalls(u, GAME, OPEN)).open?.date).toBe("2026-12-13");
    expect(await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-13", calls: five, now: OPEN })).toEqual({ ok: true });
  });
  it("uses the admin cut-off setting", async () => {
    const u = await member("gt-d");
    await getDb().execute(sql`INSERT INTO settings (setting_key, value, updated_by, updated_at) VALUES ('lottery.gamesCutoff', '14:00', 'test', NOW())`);
    // 15:00 in Singapore is after a 14:00 cut-off: the 12 Dec draw is closed, 13 Dec is next.
    expect(await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: five, now: OPEN })).toEqual({ ok: false, error: "closed" });
    expect((await getMyCalls(u, GAME, OPEN)).open?.date).toBe("2026-12-13");
  });
  it("locks digit calls", async () => {
    const u = await member("gt-e");
    expect(await lockEntry({ userId: u, game: GAME, kind: "digit", drawDate: "2026-12-12", calls: ["parity:odd", "exact:1:4"], now: OPEN })).toEqual({ ok: true });
    expect(await lockEntry({ userId: u, game: GAME, kind: "digit", drawDate: "2026-12-12", calls: ["size:big"], now: OPEN })).toEqual({ ok: false, error: "already" });
    expect(await lockEntry({ userId: await member("gt-e2"), game: GAME, kind: "digit", drawDate: "2026-12-12", calls: ["parity:maybe"], now: OPEN })).toEqual({ ok: false, error: "invalid" });
  });
});

describe("house bots", () => {
  it("lock for the draw as soon as a member locks, before any daily job", async () => {
    const u = await member("gt-n");
    await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: five, now: OPEN });
    const counted = (await getDb().execute(sql`SELECT COUNT(*) AS n FROM game_bot_entries WHERE draw_date = '2026-12-12'`))[0] as unknown as Array<{ n: number }>;
    expect(Number(counted[0]?.n)).toBe(2);
    // Their numbers stay hidden until the draw is scored.
    expect((await getBotLab(u, GAME, OPEN)).bots.filter((x) => x.house).every((x) => x.last === null)).toBe(true);
    await addLotteryDraws([fourD("2026-12-12", "5563", 4000)]);
    await scoreGames(GAME, CLOSED);
    const next = (await getMyCalls(u, GAME, CLOSED)).entries[0]!;
    expect(next.randomPoints).not.toBeNull();
    expect(next.dataPoints).not.toBeNull();
  });
});

describe("bots", () => {
  it("makes the house bots, locks every active bot once, and limits bots per member", async () => {
    const u = await member("gt-f");
    const made = await createBot({ userId: u, game: GAME, name: "Mine", strategy: "most_drawn", now: OPEN, rnd: counter() });
    expect(made.ok).toBe(true);
    const lab = await getBotLab(u, GAME, OPEN);
    expect(lab.bots.filter((b) => b.house).map((b) => b.name).sort()).toEqual(["Data Bot", "Random Bot"]);
    const mine = lab.bots.find((b) => !b.house)!;
    expect(mine.last?.date).toBe("2026-12-12");
    expect(mine.last?.numbers).toHaveLength(5);
    expect(await lockBotEntries({ game: GAME, now: OPEN, rnd: counter() })).toEqual({ date: "2026-12-12", locked: 2 }); // the two house bots; the member's bot is already locked (no member call yet, so the house bots are still open)
    expect(await lockBotEntries({ game: GAME, now: OPEN, rnd: counter() })).toEqual({ date: "2026-12-12", locked: 0 });
    await createBot({ userId: u, game: GAME, name: "Two", strategy: "random", now: OPEN });
    await createBot({ userId: u, game: GAME, name: "Three", strategy: "mirror", now: OPEN });
    expect(await createBot({ userId: u, game: GAME, name: "Four", strategy: "mirror", now: OPEN })).toEqual({ ok: false, error: "limit" });
  });
  it("rejects bad names, rules and birthdays", async () => {
    const u = await member("gt-g");
    expect(await createBot({ userId: u, game: GAME, name: "x", strategy: "mirror" })).toEqual({ ok: false, error: "name" });
    expect(await createBot({ userId: u, game: GAME, name: "Fine", strategy: "lucky" })).toEqual({ ok: false, error: "strategy" });
    expect(await createBot({ userId: u, game: GAME, name: "Fine", strategy: "birthday", param: "99" })).toEqual({ ok: false, error: "param" });
  });
  it("lets only the owner delete a bot", async () => {
    const a = await member("gt-h");
    const b = await member("gt-i");
    const made = await createBot({ userId: a, game: GAME, name: "Mine", strategy: "mirror", now: OPEN });
    if (!made.ok) throw new Error("bot not made");
    expect(await deleteBot(b, made.id)).toBe(false);
    expect(await deleteBot(a, made.id)).toBe(true);
  });
});

describe("scoring", () => {
  it("scores calls and bots from the official result only, and shows the house bots only after scoring", async () => {
    const u = await member("gt-j");
    await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: ["7777", "0002", "0003", "0004", "0005"], now: OPEN });
    await lockEntry({ userId: u, game: GAME, kind: "digit", drawDate: "2026-12-12", calls: ["parity:odd", "exact:1:7"], now: OPEN });
    await lockBotEntries({ game: GAME, now: OPEN, rnd: counter() });
    expect(await scoreGames(GAME, OPEN)).toBe(0);
    const before = await getMyCalls(u, GAME, OPEN);
    expect(before.open?.next?.randomNumbers).toEqual([]);

    // A third-party archive copy of the draw never scores a call.
    await addLotteryDraws([fourD("2026-12-12", "9999", 4000, "7777")], undefined, false, { status: "third_party" });
    expect(await scoreGames(GAME, CLOSED)).toBe(0);
    await getDb().execute(sql`DELETE FROM lottery_results WHERE draw_id IN (SELECT id FROM lottery_draws WHERE draw_key = '9999')`);
    await getDb().execute(sql`DELETE FROM lottery_draws WHERE draw_key = '9999'`);

    await addLotteryDraws([fourD("2026-12-12", "5563", 4000, "7777")]);
    const scored = await scoreGames(GAME, CLOSED);
    expect(scored).toBe(2 + 2); // two member entries and the two house bots
    expect(await scoreGames(GAME, CLOSED)).toBe(0);
    const after = await getMyCalls(u, GAME, CLOSED, 10);
    const next = after.entries.find((e) => e.kind === "next_draw")!;
    expect(next.points).toBe(100); // 7777 is the 1st prize; the others are not in the draw
    expect(next.detail?.hits).toEqual([{ number: "7777", tier: "first" }]);
    expect(next.drawKey).toBe("5563");
    expect(next.randomPoints).not.toBeNull();
    expect(next.randomNumbers).toHaveLength(5);
    const digit = after.entries.find((e) => e.kind === "digit")!;
    expect(digit.points).toBe(2 + 10); // last digit 7 is odd; first digit is 7
    expect(digit.detail?.results?.every((r) => r.right)).toBe(true);
  });
});

describe("league and badges", () => {
  it("lists only members who switched it on, with a valid name", async () => {
    const a = await member("gt-k");
    const b = await member("gt-l");
    for (const [id, calls] of [[a, ["7777", "1000", "1001", "1002", "1003"]], [b, ["7777", "1000", "1001", "1002", "1003"]]] as const) {
      await lockEntry({ userId: id, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: [...calls], now: OPEN });
    }
    await addLotteryDraws([fourD("2026-12-12", "5563", 4000, "7777")]);
    await scoreGames(GAME, CLOSED);
    expect((await getLeague(GAME, CLOSED)).seasonRows).toEqual([]);
    expect(await saveProfile(a, "me@mail.com", true)).toEqual({ ok: false, error: "name" });
    expect(await saveProfile(a, "Lucky Fox", true)).toEqual({ ok: true });
    const league = await getLeague(GAME, CLOSED);
    expect(league.seasonRows).toEqual([{ name: "Lucky Fox", points: 100, entries: 1 }]);
    expect(league.week).toEqual([{ name: "Lucky Fox", points: 100, entries: 1 }]);
    expect(league.weekStart).toBe("2026-12-07");
    await saveProfile(a, "Lucky Fox", false);
    expect((await getLeague(GAME, CLOSED)).seasonRows).toEqual([]);
  });
  it("awards the first badges from stored results", async () => {
    const u = await member("gt-m");
    await lockEntry({ userId: u, game: GAME, kind: "next_draw", drawDate: "2026-12-12", calls: ["7777", "1000", "1001", "1002", "1003"], now: OPEN });
    expect(await getBadges(u, GAME)).toEqual([]);
    await addLotteryDraws([fourD("2026-12-12", "5563", 4000, "7777")]);
    await scoreGames(GAME, CLOSED);
    expect(await getBadges(u, GAME)).toEqual(["first_call", "first_hit"]);
  });
});
