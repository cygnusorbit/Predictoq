import { isGoldGame } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";

export type StoredResult = { tier: string; position: number; value: string };
export type TierView = { tier: string; values: string[] };
export type PrizeGroup = { group: string; amount: string | null; winners: number | null };
export type DrawView = {
  gameCode: GameCode;
  drawKey: string;
  drawDate: string;
  tiers: TierView[];
  jackpot: string | null;
  groups: PrizeGroup[];
  /** True for a third-party archive draw (counted only while the game's archive switch is on). */
  archive?: boolean;
};

/** Tiers shown on cards and dashboards. */
export const SUMMARY_TIERS: Record<GameCode, string[]> = {
  sg_toto: ["main", "additional"],
  sg_4d: ["first", "second", "third"],
  th_glo: ["first", "last3f", "last3b", "last2"],
  my_magnum_4d: ["first", "second", "third"],
  my_magnum_mgold: ["mgold"],
  my_magnum_jackpot_gold: ["mgold", "golden"],
  my_magnum_life: ["main", "bonus"],
  my_magnum_powerball: ["ball"],
};

/** Tiers shown on a game page (Thai fourth and fifth prizes are stored, not shown yet). */
export const PAGE_TIERS: Record<GameCode, string[]> = {
  sg_toto: ["main", "additional"],
  sg_4d: ["first", "second", "third", "starter", "consolation"],
  th_glo: ["first", "second", "third", "last3f", "last3b", "last2", "near1"],
  my_magnum_4d: ["first", "second", "third", "special", "consolation"],
  my_magnum_mgold: ["mgold"],
  my_magnum_jackpot_gold: ["mgold", "golden"],
  my_magnum_life: ["main", "bonus"],
  my_magnum_powerball: ["ball"],
};

/** Magnum keeps each prize amount under its own key. These become prize rows: [row name, amount key, winners key]. */
/**
 * Magnum does not store the mgold and 4D Jackpot Gold numbers. Its own results page builds them from the first, second and third prize,
 * so the same is done here (checked against five draws read from the live page, see malaysiaGold.test.ts).
 */
export function mgoldNumber(first: string, second: string, third: string): string | null {
  return [first, second, third].every((v) => /^\d{4}$/.test(v)) ? `${first.slice(2)}${second.slice(2)}${third.slice(2)}` : null;
}

/** The 2-digit golden number (00 to 19) of 4D Jackpot Gold: "1" when the first prize starts with 5 or more, else "0", then its second digit. */
export function goldenNumber(first: string): string | null {
  return /^\d{4}$/.test(first) ? `${Number(first[0]) > 4 ? 1 : 0}${first[1]}` : null;
}

type MagnumRow = [string, string, string?];
const MAGNUM_4D_ROWS: MagnumRow[] = [
  ["jackpot1", "jackpot1", "jackpotWinners1"],
  ["jackpot2", "jackpot2", "jackpotWinners2"],
];

/** The two gold games take their prize rows from the same stored Magnum 4D draws. */
const MAGNUM_MGOLD_ROWS: MagnumRow[] = [["mgold", "mgold"]];
const MAGNUM_JACKPOT_GOLD_ROWS: MagnumRow[] = [
  ["goldJackpot1", "goldJackpot1", "goldJackpotWinners1"],
  ["goldJackpot2", "goldJackpot2", "goldJackpotWinners2"],
];

/** Magnum Powerball (last drawn in April 2018) has two jackpots. Jackpot 1 winners are stored in three parts (1a, 1b, 1c) whose meaning is not confirmed, so no winner count is shown for it. */
const MAGNUM_POWERBALL_ROWS: MagnumRow[] = [
  ["powerJackpot1", "jackpot1"],
  ["powerJackpot2", "jackpot2", "winners2"],
];

const MAGNUM_ROWS: Partial<Record<GameCode, MagnumRow[]>> = {
  my_magnum_4d: MAGNUM_4D_ROWS,
  my_magnum_mgold: MAGNUM_MGOLD_ROWS,
  my_magnum_jackpot_gold: MAGNUM_JACKPOT_GOLD_ROWS,
  my_magnum_powerball: MAGNUM_POWERBALL_ROWS,
};

function magnumGroups(d: Record<string, unknown>, rows: MagnumRow[]): PrizeGroup[] {
  return rows.flatMap(([group, amountKey, winnersKey]) => {
    const amount = d[amountKey];
    if (typeof amount !== "string") return [];
    const raw = winnersKey === undefined ? undefined : d[winnersKey];
    const winners = typeof raw === "string" ? Number(raw) : Number.NaN;
    return [{ group, amount, winners: Number.isFinite(winners) ? winners : null }];
  });
}

function readDetails(text: string, gameCode: GameCode): { jackpot: string | null; groups: PrizeGroup[] } {
  try {
    const d = JSON.parse(text) as { jackpot?: unknown; groups?: unknown };
    const groups = Array.isArray(d.groups)
      ? d.groups.flatMap((g: unknown) => {
          const x = g as { group?: unknown; amount?: unknown; winners?: unknown };
          if (typeof x.group !== "string") return [];
          return [{ group: x.group, amount: typeof x.amount === "string" ? x.amount : null, winners: typeof x.winners === "number" ? x.winners : null }];
        })
      : [];
    const magnumRows = MAGNUM_ROWS[gameCode];
    // The Magnum 4D jackpot belongs to Magnum 4D, not to the gold games read from the same draw.
    const jackpot = typeof d.jackpot === "string" && !isGoldGame(gameCode) ? d.jackpot : null;
    return { jackpot, groups: magnumRows ? magnumGroups(d as Record<string, unknown>, magnumRows) : groups };
  } catch {
    return { jackpot: null, groups: [] };
  }
}

export function buildDrawView(
  gameCode: GameCode,
  drawKey: string,
  drawDate: string,
  detailsText: string,
  results: StoredResult[],
  show: string[] = SUMMARY_TIERS[gameCode],
): DrawView {
  const tiers = show
    .map((tier) => ({
      tier,
      values: results.filter((r) => r.tier === tier).sort((a, b) => a.position - b.position).map((r) => r.value),
    }))
    .filter((t) => t.values.length > 0);
  const d = readDetails(detailsText, gameCode);
  if (isGoldGame(gameCode)) {
    // The gold numbers are worked out from the first three prizes of the Magnum 4D draw (see mgoldNumber and goldenNumber).
    const one = (tier: string): string => results.filter((r) => r.tier === tier).sort((a, b) => a.position - b.position)[0]?.value ?? "";
    const mgold = mgoldNumber(one("first"), one("second"), one("third"));
    const golden = gameCode === "my_magnum_jackpot_gold" ? goldenNumber(one("first")) : null;
    const goldTiers = [{ tier: "mgold", values: mgold === null ? [] : [mgold] }, { tier: "golden", values: golden === null ? [] : [golden] }].filter((x) => x.values.length > 0);
    return { gameCode, drawKey, drawDate, tiers: goldTiers, jackpot: null, groups: d.groups };
  }
  return { gameCode, drawKey, drawDate, tiers, jackpot: d.jackpot, groups: d.groups };
}

/** "1270024.00" -> "1,270,024". Null stays null. */
export function formatAmount(text: string | null): string | null {
  if (text === null) return null;
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

/** Numbers matched by one random set of six TOTO numbers: 6 x 6 / 49. */
export const TOTO_EXPECTED_MATCHES = 36 / 49;

/** The rating needs this many scored lists, so a lucky few cannot mislead. */
export const MIN_SCORED_LISTS = 10;

/** Average numbers matched divided by what chance gives. 1 means no better than chance. */
export function accuracyRating(avgMatched: number): number {
  return avgMatched / TOTO_EXPECTED_MATCHES;
}

export function formatRating(avgMatched: number): string {
  return accuracyRating(avgMatched).toFixed(2);
}

/** Bar fill for the rating meter: 0 to 5 times chance mapped to 0 to 100 percent. */
export function meterPercent(avgMatched: number): number {
  return Math.max(0, Math.min(100, (accuracyRating(avgMatched) / 5) * 100));
}

// ---- Number frequency (TOTO) ----

export const TOTO_COUNT = 49;
export type FreqMark = "above" | "below" | "near";
export type FreqCell = { n: number; count: number; mark: FreqMark };
export type Frequency = { cells: FreqCell[]; expected: number; sd: number };

/** How often each number of the game was drawn, marked against chance: more than one standard deviation above or below the average. TOTO is 6 of 49 unless another rule is given. */
export function frequencyCells(counts: Map<number, number>, draws: number, rule: { pick: number; of: number } = { pick: 6, of: TOTO_COUNT }): Frequency {
  const p = rule.pick / rule.of;
  const expected = draws * p;
  const sd = Math.sqrt(draws * p * (1 - p));
  const cells: FreqCell[] = [];
  for (let n = 1; n <= rule.of; n++) {
    const count = counts.get(n) ?? 0;
    const mark: FreqMark = draws === 0 ? "near" : count > expected + sd ? "above" : count < expected - sd ? "below" : "near";
    cells.push({ n, count, mark });
  }
  return { cells, expected, sd };
}

export function extremes(cells: FreqCell[]): { most: FreqCell; least: FreqCell } | null {
  if (cells.length === 0) return null;
  let most = cells[0]!;
  let least = cells[0]!;
  for (const c of cells) {
    if (c.count > most.count) most = c;
    if (c.count < least.count) least = c;
  }
  return { most, least };
}

// ---- Locked picks ----

export type PickView = {
  id: number;
  targetDate: string;
  method: string;
  numbers: string[];
  reason: string;
  lockedAt: string;
  matched: number | null;
};

/** "7 14 21" -> ["07", "14", "21"]. */
export function parsePickNumbers(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((v) => v !== "")
    .map((v) => (/^\d$/.test(v) ? `0${v}` : v));
}

export function matchedCount(numbers: string[], winning: string[]): number {
  const set = new Set(winning);
  return numbers.filter((n) => set.has(n)).length;
}

/** "2026-12-06" -> "Sun, 06 Dec 2026". Falls back to the text given when it is not a date. */
export function formatDrawDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).replace(/^(\w+) /, "$1, ");
}

/** Years between two ISO dates, one decimal (for example 12.9). 0 when either is not a date or the order is wrong. */
export function yearsBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return 0;
  return Math.round(((to - from) / (365.25 * 86_400_000)) * 10) / 10;
}

/** Page numbers to show: first, last, and the current page with one neighbour each side. `null` marks a gap. */
export function pageWindow(page: number, pages: number): Array<number | null> {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) out.push(null);
    out.push(n);
  });
  return out;
}

/** Read a 1-based page number from the query string and keep it inside 1..pages. */
export function parsePage(raw: string | undefined, pages: number): number {
  const n = Number.parseInt(raw ?? "1", 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, Math.max(1, pages));
}

export type FindQuery = { kind: "key"; key: string } | { kind: "date"; date: string };

/** Understand what was typed in the draw search box: a draw number, or a date as 2026-12-05 or 05/12/2026. Null when it is neither. */
export function parseFind(raw: string | undefined): FindQuery | null {
  const text = (raw ?? "").trim();
  if (text === "") return null;
  const num = /^(?:draw\s*)?#?(\d{1,6})$/i.exec(text);
  if (num?.[1]) return { kind: "key", key: String(Number.parseInt(num[1], 10)) };
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const parts = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : null;
  if (!parts) return null;
  const [y, m, d] = parts.map((x) => Number.parseInt(x ?? "", 10));
  if (!y || !m || !d) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { kind: "date", date: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}

/** How many times one exact 4-digit number would be expected to win by chance: each stored prize is a 1 in 10,000 draw. */
export function fourDExpected(prizes: number): number {
  return prizes / 10000;
}

export const FOURD_TIER_ORDER = ["first", "second", "third", "starter", "consolation"] as const;

/** Count hits per prize tier, in prize order, zeros included. The fourth group is "starter" in Singapore and "special" for Magnum. */
export function countByTier(hits: Array<{ tier: string }>, group: "starter" | "special" = "starter"): Array<{ tier: string; count: number }> {
  const order = FOURD_TIER_ORDER.map((tier) => (tier === "starter" ? group : tier));
  return order.map((tier) => ({ tier, count: hits.filter((h) => h.tier === tier).length }));
}

/** Every other order of the same digits (1234 gives 23 more numbers). Empty when all digits are the same. */
export function otherOrders(number: string): string[] {
  const out = new Set<string>();
  const walk = (rest: string[], acc: string): void => {
    if (rest.length === 0) {
      out.add(acc);
      return;
    }
    rest.forEach((c, i) => walk([...rest.slice(0, i), ...rest.slice(i + 1)], acc + c));
  };
  walk(number.split(""), "");
  out.delete(number);
  return [...out].sort();
}

/** The date `months` calendar months before a YYYY-MM-DD date. The day is kept, or cut back to the end of a shorter month. */
export function monthsBefore(date: string, months: number): string {
  const parts = date.slice(0, 10).split("-").map(Number);
  const y = parts[0] ?? 0;
  const m = parts[1] ?? 1;
  const d = parts[2] ?? 1;
  const total = y * 12 + (m - 1) - months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Last day of a YYYY-MM month, as YYYY-MM-DD. */
export function monthEnd(month: string): string {
  const parts = month.split("-").map(Number);
  const last = new Date(Date.UTC(parts[0] ?? 0, parts[1] ?? 1, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

/** The 4D search period shown first: the last `years` years up to the newest draw, as YYYY-MM. */
export function defaultSearchPeriod(newest: string, years = 10): { from: string; to: string } {
  return { from: monthsBefore(newest, years * 12).slice(0, 7), to: newest.slice(0, 7) };
}

/** Ways to choose k items from n. */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

type NumberSpread = { pick: number; of: number };
const TOTO_SPREAD: NumberSpread = { pick: 6, of: 49 };

/** Chance that k chosen numbers are all among the `pick` numbers drawn from 1 to `of`: C(pick,k) / C(of,k). */
export function numbersChance(k: number, rule: NumberSpread): number {
  return k < 1 || k > rule.pick ? 0 : choose(rule.pick, k) / choose(rule.of, k);
}

/** How many draws out of `draws` would contain all k chosen numbers by chance. */
export function numbersExpected(draws: number, k: number, rule: NumberSpread): number {
  return draws * numbersChance(k, rule);
}

/** The same two figures for TOTO (6 of 49). */
export const totoChance = (k: number): number => numbersChance(k, TOTO_SPREAD);
export const totoExpected = (draws: number, k: number): number => numbersExpected(draws, k, TOTO_SPREAD);

/** Thai prize tiers a number of 2, 3 or 6 digits can match, and how many numbers of that kind each draw has. */
export function thaiTiersFor(digits: number): { tiers: string[]; perDraw: number } | null {
  if (digits === 6) return { tiers: ["first", "second", "third", "fourth", "fifth", "near1"], perDraw: 168 };
  if (digits === 3) return { tiers: ["last3f", "last3b"], perDraw: 4 };
  if (digits === 2) return { tiers: ["last2"], perDraw: 1 };
  return null;
}

/** Times a number of `digits` digits would be expected to win over `draws` draws by chance. */
export function thaiExpected(draws: number, digits: number): number {
  const t = thaiTiersFor(digits);
  return t ? (draws * t.perDraw) / 10 ** digits : 0;
}

/** Parse "07, 12 5" into distinct two-digit numbers from 1 to `rule.of`, at most `rule.pick` of them, or null when anything is invalid. */
export function parseNumbers(raw: string[], rule: NumberSpread): string[] | null {
  const out: string[] = [];
  for (const r of raw) {
    const v = r.trim();
    if (v === "") continue;
    if (!/^\d{1,2}$/.test(v)) return null;
    const n = Number(v);
    if (n < 1 || n > rule.of) return null;
    const padded = String(n).padStart(2, "0");
    if (out.includes(padded)) return null;
    out.push(padded);
  }
  return out.length >= 1 && out.length <= rule.pick ? out.sort() : null;
}

/** The same for TOTO (1 to 6 numbers from 1 to 49). */
export const parseTotoNumbers = (raw: string[]): string[] | null => parseNumbers(raw, TOTO_SPREAD);

/** Prize group (1 to 7) a TOTO ticket of six numbers wins, or 0 for none. Group 2, 4 and 6 need the additional number. */
export function totoGroup(matched: number, extra: boolean): number {
  if (matched === 6) return 1;
  if (matched === 5) return extra ? 2 : 3;
  if (matched === 4) return extra ? 4 : 5;
  if (matched === 3) return extra ? 6 : 7;
  return 0;
}
