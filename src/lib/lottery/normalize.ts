/**
 * Turns the three collected sources into one draw shape and checks every draw.
 * Pure code: no database, so it is fully testable. Bad data throws LotteryDataError.
 */
/** Malaysia, the Magnum games: 4D, Magnum Life and Magnum Powerball (Powerball ended in April 2018). */
export type MagnumGameCode = "my_magnum_4d" | "my_magnum_life" | "my_magnum_powerball";

/** mgold and 4D Jackpot Gold are their own games, but have no draws of their own: they are read from the Magnum 4D draws that include them. */
export type GoldGameCode = "my_magnum_mgold" | "my_magnum_jackpot_gold";

export type GameCode = "sg_toto" | "sg_4d" | "th_glo" | MagnumGameCode | GoldGameCode;

/** The games the first collectors, importers and verifier were written for (Singapore and Thailand). */
export type ClassicGameCode = Exclude<GameCode, MagnumGameCode | GoldGameCode>;

export type PrizeResult = {
  tier: string;
  position: number;
  value: string;
  prizeAmount: string | null;
};

export type DrawInput = {
  gameCode: GameCode;
  drawKey: string;
  drawDate: string; // YYYY-MM-DD, the official draw date
  details: Record<string, unknown>;
  results: PrizeResult[];
};

export class LotteryDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LotteryDataError";
  }
}

const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

function isRealDate(iso: string): boolean {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** "Mon, 11 Dec 2023" -> "2023-12-11". */
export function parseSingaporeDate(text: string): string {
  const m = /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})/.exec(text);
  const month = m ? MONTHS[m[2]!] : undefined;
  if (!m || !month) throw new LotteryDataError(`Unreadable date: ${text}`);
  const iso = `${m[3]}-${month}-${m[1]!.padStart(2, "0")}`;
  if (!isRealDate(iso)) throw new LotteryDataError(`Not a real date: ${text}`);
  return iso;
}

/** "$1,200,779" -> "1200779.00"; "-" or empty -> null. */
export function parseMoney(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const digits = text.replace(/[$,\s]/g, "");
  if (digits === "" || digits === "-") return null;
  if (!/^\d+(\.\d+)?$/.test(digits)) throw new LotteryDataError(`Unreadable amount: ${text}`);
  return Number(digits).toFixed(2);
}

function whole(text: unknown): number | null {
  if (typeof text !== "string") return null;
  const d = text.replace(/[,\s]/g, "");
  if (d === "" || d === "-") return null;
  if (!/^\d+$/.test(d)) throw new LotteryDataError(`Unreadable count: ${text}`);
  return Number(d);
}

function drawNumber(v: unknown, label: string): string {
  if (!Number.isInteger(v) || (v as number) < 1) throw new LotteryDataError(`${label}: bad draw number ${String(v)}`);
  return String(v);
}

export type TotoRaw = {
  drawNumber: unknown;
  date: string;
  numbers: unknown;
  additional: unknown;
  jackpot?: unknown;
  groups?: Array<{ group: string; amount: unknown; shares: unknown }>;
};

export function normalizeToto(raw: TotoRaw): DrawInput {
  const key = drawNumber(raw.drawNumber, "TOTO");
  const label = `TOTO ${key}`;
  const nums = raw.numbers;
  if (!Array.isArray(nums) || nums.length !== 6 || nums.some((n) => !Number.isInteger(n) || n < 1 || n > 49)) {
    throw new LotteryDataError(`${label}: need 6 whole numbers from 1 to 49`);
  }
  if (new Set(nums).size !== 6) throw new LotteryDataError(`${label}: repeated number`);
  const add = raw.additional;
  if (!Number.isInteger(add) || (add as number) < 1 || (add as number) > 49 || nums.includes(add)) {
    throw new LotteryDataError(`${label}: bad additional number`);
  }
  const groups = raw.groups ?? [];
  if (groups.length !== 7) throw new LotteryDataError(`${label}: need 7 prize groups, found ${groups.length}`);

  const sorted = [...(nums as number[])].sort((a, b) => a - b);
  const results: PrizeResult[] = sorted.map((n, i) => ({
    tier: "main", position: i + 1, value: String(n).padStart(2, "0"), prizeAmount: null,
  }));
  results.push({ tier: "additional", position: 1, value: String(add).padStart(2, "0"), prizeAmount: null });
  return {
    gameCode: "sg_toto",
    drawKey: key,
    drawDate: parseSingaporeDate(raw.date),
    details: {
      jackpot: parseMoney(raw.jackpot),
      groups: groups.map((g) => ({ group: g.group, amount: parseMoney(g.amount), winners: whole(g.shares) })),
    },
    results,
  };
}

export type FourDRaw = {
  drawNumber: unknown;
  date: string;
  first: unknown;
  second: unknown;
  third: unknown;
  starter: unknown;
  consolation: unknown;
};

const FOUR = /^\d{4}$/;

export function normalize4d(raw: FourDRaw): DrawInput {
  const key = drawNumber(raw.drawNumber, "4D");
  const label = `4D ${key}`;
  const single = (v: unknown, name: string): string => {
    if (typeof v !== "string" || !FOUR.test(v)) throw new LotteryDataError(`${label}: bad ${name} prize`);
    return v;
  };
  const list = (v: unknown, name: string, fits: (n: number) => boolean, rule: string): string[] => {
    if (!Array.isArray(v) || !fits(v.length) || v.some((x) => typeof x !== "string" || !FOUR.test(x))) {
      throw new LotteryDataError(`${label}: need ${rule} ${name} numbers`);
    }
    return v as string[];
  };
  const results: PrizeResult[] = [
    { tier: "first", position: 1, value: single(raw.first, "first"), prizeAmount: null },
    { tier: "second", position: 1, value: single(raw.second, "second"), prizeAmount: null },
    { tier: "third", position: 1, value: single(raw.third, "third"), prizeAmount: null },
    ...list(raw.starter, "starter", (n) => n >= 2 && n <= 20 && n % 2 === 0, "an even count (2 to 20) of").map((value, i) => ({ tier: "starter", position: i + 1, value, prizeAmount: null })),
    ...list(raw.consolation, "consolation", (n) => n === 10, "10").map((value, i) => ({ tier: "consolation", position: i + 1, value, prizeAmount: null })),
  ];
  return { gameCode: "sg_4d", drawKey: key, drawDate: parseSingaporeDate(raw.date), details: {}, results };
}

export type ThaiRaw = {
  date: string;
  period?: unknown;
  data: Record<string, { price?: string; number?: Array<{ round: number; value: string }> }>;
};

/** Expected count and digit length for each Thai prize tier. */
export const THAI_TIERS: Record<string, { count: number; digits: number }> = {
  first: { count: 1, digits: 6 },
  second: { count: 5, digits: 6 },
  third: { count: 10, digits: 6 },
  fourth: { count: 50, digits: 6 },
  fifth: { count: 100, digits: 6 },
  last2: { count: 1, digits: 2 },
  last3f: { count: 2, digits: 3 },
  last3b: { count: 2, digits: 3 },
  near1: { count: 2, digits: 6 },
};

/** Before this date the front-3 prize did not exist and the back-3 prize had 4 numbers instead of 2. */
export const THAI_FRONT3_FROM = "2015-09-01";

/** Count and digit length a Thai tier must have on a given draw date. */
export function thaiRule(tier: string, date: string): { count: number; digits: number } | undefined {
  const base = THAI_TIERS[tier];
  if (!base) return undefined;
  if (date < THAI_FRONT3_FROM) {
    if (tier === "last3f") return { count: 0, digits: 3 };
    if (tier === "last3b") return { count: 4, digits: 3 };
  }
  return base;
}

export function normalizeThai(raw: ThaiRaw): DrawInput {
  if (typeof raw.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || !isRealDate(raw.date)) {
    throw new LotteryDataError(`GLO: bad date ${String(raw.date)}`);
  }
  const label = `GLO ${raw.date}`;
  const results: PrizeResult[] = [];
  for (const tier of Object.keys(THAI_TIERS)) {
    const rule = thaiRule(tier, raw.date)!;
    const block = raw.data?.[tier];
    const nums = block?.number ?? [];
    if (nums.length !== rule.count) throw new LotteryDataError(`${label}: ${tier} needs ${rule.count} numbers, found ${nums.length}`);
    const amount = parseMoney(block?.price);
    const seen = new Set<number>();
    for (const n of nums) {
      if (!Number.isInteger(n.round) || n.round < 1 || seen.has(n.round)) throw new LotteryDataError(`${label}: bad round in ${tier}`);
      seen.add(n.round);
      if (!new RegExp(`^\\d{${rule.digits}}$`).test(n.value)) throw new LotteryDataError(`${label}: bad ${tier} number ${n.value}`);
      results.push({ tier, position: n.round, value: n.value, prizeAmount: amount });
    }
  }
  results.sort((a, b) => (a.tier === b.tier ? a.position - b.position : 0));
  const period = Array.isArray(raw.period) ? raw.period.filter((x) => Number.isInteger(x)) : [];
  return { gameCode: "th_glo", drawKey: raw.date, drawDate: raw.date, details: { period, ...(raw.date < THAI_FRONT3_FROM ? { era: "before-2015-09" } : {}) }, results };
}

/** Same draw, same text. Used to spot a stored draw that now disagrees with a fresh copy. */
export function fingerprint(results: PrizeResult[]): string {
  return results
    .map((r) => `${r.tier}:${r.position}=${r.value}`)
    .sort()
    .join("|");
}

export type NormalizeReport = { draws: DrawInput[]; errors: string[] };

export function normalizeAll<T>(rows: T[], fn: (row: T) => DrawInput): NormalizeReport {
  const draws: DrawInput[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    try {
      const d = fn(row);
      if (seen.has(d.drawKey)) throw new LotteryDataError(`${d.gameCode} ${d.drawKey}: listed twice`);
      seen.add(d.drawKey);
      draws.push(d);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : "unknown error");
    }
  }
  return { draws, errors };
}
