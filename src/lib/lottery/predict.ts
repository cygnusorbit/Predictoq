import { birthdayNumbers, type RandomInt } from "@/lib/lottery/play";

/**
 * Pure rules of the calling games (Call the Next Draw, Digit Forecast, Strategy Bot Lab, League). No database here,
 * so every rule can be tested. Singapore 4D is drawn on Wednesday, Saturday and Sunday at 18:30 Singapore time.
 */

const FOUR_DIGITS = /^\d{4}$/;
const pad4 = (n: number): string => String(n).padStart(4, "0");

/** Singapore has no daylight saving: always UTC+8. */
const SG_HOURS = 8;
/** UTC weekday numbers of the 4D draw days: Sunday, Wednesday, Saturday. */
const FOURD_DRAW_DAYS = new Set([0, 3, 6]);
export const DEFAULT_CUTOFF = "18:00";
/** Every Call the Next Draw entry, and every bot, holds exactly this many numbers, so scores can be compared. */
export const NUMBERS_PER_ENTRY = 5;

/** Reads "HH:MM"; anything else gives the default, so a bad setting can never open or close the games by accident. */
export function parseCutoff(value: string | undefined): { hour: number; minute: number } {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? "") ?? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(DEFAULT_CUTOFF);
  return { hour: Number(m![1]), minute: Number(m![2]) };
}

const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

/** The moment calls for a draw date close: that day at the cut-off, Singapore time. */
export function cutoffInstant(drawDate: string, cutoff: string | undefined): Date {
  const { hour, minute } = parseCutoff(cutoff);
  const [y, mo, d] = drawDate.split("-").map(Number);
  return new Date(Date.UTC(y!, mo! - 1, d!, hour - SG_HOURS, minute));
}

export const isDrawDay = (drawDate: string): boolean => FOURD_DRAW_DAYS.has(new Date(`${drawDate}T00:00:00Z`).getUTCDay());

/** The next `count` draw dates that can still take calls, oldest first. A day is open until its cut-off. */
export function openDrawDates(now: Date, count: number, cutoff: string | undefined): string[] {
  const out: string[] = [];
  const day = new Date(`${isoDate(new Date(now.getTime() + SG_HOURS * 3600_000))}T00:00:00Z`);
  for (let i = 0; i < 40 && out.length < count; i++) {
    const iso = isoDate(day);
    if (FOURD_DRAW_DAYS.has(day.getUTCDay()) && now.getTime() < cutoffInstant(iso, cutoff).getTime()) out.push(iso);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

// ---- Call the Next Draw -------------------------------------------------------------------------------------------

/** Points per prize a number wins. Rarer prizes are worth more; this is a score, not money. */
export const TIER_POINTS: Record<string, number> = { first: 100, second: 50, third: 25, starter: 10, special: 10, consolation: 5 };
/** How many prizes of each tier a 4D draw holds (23 in all). */
const PRIZES_PER_TIER: Record<string, number> = { first: 1, second: 1, third: 1, starter: 10, consolation: 10 };
export const PRIZES_PER_DRAW = 23;

/** Reads five different 4-digit numbers, or null. */
export function parseCalledNumbers(list: unknown): string[] | null {
  if (!Array.isArray(list) || list.length !== NUMBERS_PER_ENTRY) return null;
  if (!list.every((x): x is string => typeof x === "string" && FOUR_DIGITS.test(x))) return null;
  return new Set(list).size === list.length ? list : null;
}

/** A stored draw as tier -> values (the same tier names the pages use; Magnum's "special" is scored like "starter"). */
export type DrawTiers = Record<string, string[]>;
export type NumberHit = { number: string; tier: string };
export type NumberScore = { points: number; hits: NumberHit[] };

/** Points for numbers against one official draw: every prize a number appears in counts once. */
export function scoreNumbers(numbers: string[], tiers: DrawTiers): NumberScore {
  const hits: NumberHit[] = [];
  for (const number of numbers) for (const [tier, values] of Object.entries(tiers)) for (const v of values) if (v === number) hits.push({ number, tier });
  return { points: hits.reduce((sum, h) => sum + (TIER_POINTS[h.tier] ?? 0), 0), hits };
}

/** Points one number is expected to score in one draw by luck alone. */
export const expectedPointsPerNumber = (): number => Object.entries(PRIZES_PER_TIER).reduce((sum, [tier, n]) => sum + (n / 10000) * (TIER_POINTS[tier] ?? 0), 0);

/** "About 1 in N": the chance that at least one of `count` numbers wins any prize of one draw. */
export function anyPrizeOneIn(count: number): number {
  const p = 1 - Math.pow(1 - PRIZES_PER_DRAW / 10000, count);
  return Math.round(1 / p);
}

// ---- Digit Forecast -----------------------------------------------------------------------------------------------

export type DigitCall =
  | { kind: "parity"; pick: "odd" | "even" }
  | { kind: "size"; pick: "big" | "small" }
  | { kind: "lead"; pick: "high" | "low" }
  | { kind: "exact"; pos: 1 | 2 | 3 | 4; digit: number };

export const DIGIT_KINDS = ["parity", "size", "lead", "exact"] as const;

export function encodeDigitCall(c: DigitCall): string {
  return c.kind === "exact" ? `exact:${c.pos}:${c.digit}` : `${c.kind}:${c.pick}`;
}

function decodeDigitCall(text: string): DigitCall | null {
  const [kind, a, b] = text.split(":");
  if (kind === "parity" && (a === "odd" || a === "even") && b === undefined) return { kind, pick: a };
  if (kind === "size" && (a === "big" || a === "small") && b === undefined) return { kind, pick: a };
  if (kind === "lead" && (a === "high" || a === "low") && b === undefined) return { kind, pick: a };
  if (kind === "exact" && /^[1-4]$/.test(a ?? "") && /^\d$/.test(b ?? "")) return { kind, pos: Number(a) as 1 | 2 | 3 | 4, digit: Number(b) };
  return null;
}

/** Reads 1 to 4 calls, at most one of each kind, or null. */
export function parseDigitCalls(list: unknown): DigitCall[] | null {
  if (!Array.isArray(list) || list.length < 1 || list.length > DIGIT_KINDS.length) return null;
  const calls: DigitCall[] = [];
  for (const x of list) {
    const c = typeof x === "string" ? decodeDigitCall(x) : null;
    if (!c) return null;
    calls.push(c);
  }
  return new Set(calls.map((c) => c.kind)).size === calls.length ? calls : null;
}

/** Big when the four digits add up to 18 or more. */
const digitSum = (n: string): number => [...n].reduce((s, d) => s + Number(d), 0);

/** Does the call hold for this first-prize number? */
export function callHolds(call: DigitCall, first: string): boolean {
  switch (call.kind) {
    case "parity":
      return (Number(first[3]) % 2 === 1) === (call.pick === "odd");
    case "size":
      return (digitSum(first) >= 18) === (call.pick === "big");
    case "lead":
      return (Number(first[0]) >= 5) === (call.pick === "high");
    case "exact":
      return Number(first[call.pos - 1]) === call.digit;
  }
}

const chanceCache = new Map<string, number>();
/** Exact chance a call holds for a random first prize, counted over all 10,000 numbers. */
export function callChance(call: DigitCall): number {
  const key = encodeDigitCall(call);
  const known = chanceCache.get(key);
  if (known !== undefined) return known;
  let n = 0;
  for (let i = 0; i < 10000; i++) if (callHolds(call, pad4(i))) n++;
  chanceCache.set(key, n / 10000);
  return n / 10000;
}

/** Points for a right call: the rounder the odds, the fewer points. A coin-flip call is worth 2, an exact digit 10. */
export const callPoints = (call: DigitCall): number => Math.round(1 / callChance(call));

export type DigitResult = { call: string; right: boolean; points: number };
export function scoreDigitCalls(calls: DigitCall[], first: string): { points: number; results: DigitResult[] } {
  const results = calls.map((c) => {
    const right = callHolds(c, first);
    return { call: encodeDigitCall(c), right, points: right ? callPoints(c) : 0 };
  });
  return { points: results.reduce((s, r) => s + r.points, 0), results };
}

// ---- Strategy bots --------------------------------------------------------------------------------------------------

export const BOT_STRATEGIES = ["most_drawn", "least_drawn", "longest_gap", "repeat_last", "mirror", "birthday", "random"] as const;
export type BotStrategy = (typeof BOT_STRATEGIES)[number];
export const isBotStrategy = (v: string): v is BotStrategy => (BOT_STRATEGIES as readonly string[]).includes(v);
/** Past draws a bot looks at (about three years of draws). */
export const BOT_WINDOW = 300;
export const HOUSE_USER = 0;
export const HOUSE_BOTS = [
  { name: "Random Bot", strategy: "random" as const },
  { name: "Data Bot", strategy: "most_drawn" as const },
];

const randomNumber = (rnd: RandomInt): string => pad4(rnd(10000));

function shuffled<T>(list: readonly T[], rnd: RandomInt): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The first `count` different numbers of `list`, topped up with random ones when too few. */
function fill(list: string[], count: number, rnd: RandomInt): string[] {
  const out = [...new Set(list)].slice(0, count);
  for (let tries = 0; out.length < count && tries < 1000; tries++) {
    const n = randomNumber(rnd);
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

/** A birthday written as DDMM, for the birthday bot. */
export function birthdayParam(day: number, month: number): string | null {
  const ok = birthdayNumbers(day, month);
  return ok ? `${String(day).padStart(2, "0")}${String(month).padStart(2, "0")}` : null;
}

/**
 * The numbers a bot locks. `history` holds past draws newest first, each as every prize number of the draw
 * (first, second, third, starter, consolation). Nothing here is a forecast: the bots only apply a plain rule.
 */
export function botPicks(strategy: BotStrategy, history: string[][], count: number, rnd: RandomInt, param?: string | null): string[] {
  const past = history.slice(0, BOT_WINDOW);
  switch (strategy) {
    case "random":
      return fill([], count, rnd);
    case "most_drawn":
    case "least_drawn": {
      const seen = new Map<string, number>();
      for (const draw of past) for (const v of draw) seen.set(v, (seen.get(v) ?? 0) + 1);
      if (strategy === "most_drawn") {
        const ranked = shuffled([...seen.entries()], rnd).sort((a, b) => b[1] - a[1]);
        return fill(ranked.map((x) => x[0]), count, rnd);
      }
      const out: string[] = [];
      for (let tries = 0; out.length < count && tries < 2000; tries++) {
        const n = randomNumber(rnd);
        if (!seen.has(n) && !out.includes(n)) out.push(n);
      }
      return fill(out, count, rnd);
    }
    case "longest_gap": {
      const lastSeen = new Map<string, number>();
      past.forEach((draw, i) => {
        for (const v of draw) lastSeen.set(v, i);
      });
      const ranked = shuffled([...lastSeen.entries()], rnd).sort((a, b) => b[1] - a[1]);
      return fill(ranked.map((x) => x[0]), count, rnd);
    }
    case "repeat_last":
      return fill(past[0] ?? [], count, rnd);
    case "mirror":
      return fill((past[0] ?? []).map((v) => [...v].reverse().join("")), count, rnd);
    case "birthday": {
      const day = Number((param ?? "").slice(0, 2));
      const month = Number((param ?? "").slice(2, 4));
      return fill(birthdayNumbers(day, month) ?? [], count, rnd);
    }
  }
}

// ---- League, seasons and badges ---------------------------------------------------------------------------------

/** A season is a calendar year. */
export const seasonOf = (drawDate: string): string => drawDate.slice(0, 4);

/** The Monday of the week a draw date falls in. */
export function weekStartOf(drawDate: string): string {
  const d = new Date(`${drawDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return isoDate(d);
}

/** The league name rules: 2 to 30 characters, no links or at-signs, trimmed. Null when not allowed. */
export function cleanLeagueName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 30) return null;
  if (/[@<>]|https?:|www\./i.test(name)) return null;
  return name;
}

export type BadgeId = "first_call" | "ten_calls" | "first_hit" | "beat_random_3" | "digit_streak_5" | "clean_sweep";
export const BADGE_IDS: BadgeId[] = ["first_call", "ten_calls", "first_hit", "beat_random_3", "digit_streak_5", "clean_sweep"];

export type BadgeInput = {
  /** Scored Call the Next Draw entries, with the Random Bot's points for the same draw (null when it has none). */
  next: Array<{ date: string; points: number; hits: number; randomPoints: number | null }>;
  /** Scored Digit Forecast entries. */
  digits: Array<{ date: string; right: number; total: number }>;
};

/** Longest run, in date order, of items for which `ok` holds. */
export function longestRun<T extends { date: string }>(items: T[], ok: (x: T) => boolean): number {
  let best = 0;
  let run = 0;
  for (const x of [...items].sort((a, b) => a.date.localeCompare(b.date))) {
    run = ok(x) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function earnedBadges(input: BadgeInput): BadgeId[] {
  const total = input.next.length + input.digits.length;
  const earned: BadgeId[] = [];
  if (total >= 1) earned.push("first_call");
  if (total >= 10) earned.push("ten_calls");
  if (input.next.some((x) => x.hits > 0)) earned.push("first_hit");
  if (longestRun(input.next, (x) => x.randomPoints !== null && x.points > x.randomPoints) >= 3) earned.push("beat_random_3");
  if (longestRun(input.digits, (x) => x.right >= 1) >= 5) earned.push("digit_streak_5");
  if (input.digits.some((x) => x.total >= 3 && x.right === x.total)) earned.push("clean_sweep");
  return earned;
}

/** Game codes that have the calling games. */
export const CALL_GAMES = ["sg_4d"] as const;
export const isCallGame = (v: string): v is (typeof CALL_GAMES)[number] => (CALL_GAMES as readonly string[]).includes(v);
