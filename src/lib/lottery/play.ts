import { countByTier, fourDExpected, type TierView } from "@/lib/lottery/view";

/** Gives a whole number from 0 up to (not including) max. Server code passes crypto.randomInt; tests pass a fixed sequence. */
export type RandomInt = (max: number) => number;

const FOUR_DIGITS = /^\d{4}$/;
const pad2 = (n: number): string => String(n).padStart(2, "0");
const pad4 = (n: number): string => String(n).padStart(4, "0");

/** Days in each month of a leap year, so 29 February is a valid birthday. */
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** The 4-digit numbers a birthday gives: day then month (DDMM) and month then day (MMDD), once each. Null for a day that does not exist. */
export function birthdayNumbers(day: number, month: number): string[] | null {
  if (!Number.isInteger(day) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  if (day < 1 || day > DAYS_IN_MONTH[month - 1]!) return null;
  return [...new Set([`${pad2(day)}${pad2(month)}`, `${pad2(month)}${pad2(day)}`])];
}

export type NumberListResult = { ok: true; numbers: string[] } | { ok: false; error: "empty" | "bad-number" | "too-many" };

/** Reads "1234,5678" into unique 4-digit numbers in the order given. `max` is the admin limit on how many one replay may check. */
export function parseNumberList(raw: string, max: number): NumberListResult {
  const parts = raw.split(",").map((x) => x.trim()).filter((x) => x !== "");
  if (parts.length === 0) return { ok: false, error: "empty" };
  if (parts.some((x) => !FOUR_DIGITS.test(x))) return { ok: false, error: "bad-number" };
  const numbers = [...new Set(parts)];
  if (numbers.length > max) return { ok: false, error: "too-many" };
  return { ok: true, numbers };
}

export type ReplayHit = { drawKey: string; drawDate: string; tier: string; value: string };
export type ReplayRow = { number: string; total: number; tiers: Array<{ tier: string; count: number }>; lastKey: string | null; lastDate: string | null };
export type ReplaySummary = { draws: number; prizes: number; expected: number; rows: ReplayRow[] };

/** One row per number, in the order given: prizes won per tier and the newest draw it came up in. `hits` must be newest first, as searchFourD returns them. */
export function replaySummary(numbers: string[], found: { draws: number; prizes: number; hits: ReplayHit[] }, group: "starter" | "special" = "starter"): ReplaySummary {
  const rows = numbers.map((number) => {
    const own = found.hits.filter((h) => h.value === number);
    const last = own[0];
    return { number, total: own.length, tiers: countByTier(own, group), lastKey: last?.drawKey ?? null, lastDate: last?.drawDate ?? null };
  });
  return { draws: found.draws, prizes: found.prizes, expected: fourDExpected(found.prizes), rows };
}

/** The prizes of one 4D draw as one card: three top prizes shown large, starter (or special) and consolation shown small. */
export type FourDCard = { first: string; second: string; third: string; starter: string[]; consolation: string[] };

/** Builds a card from a stored draw. Null when the first, second or third prize is missing, so such a draw is never used in a round. */
export function cardFromTiers(tiers: TierView[], group: "starter" | "special" = "starter"): FourDCard | null {
  const one = (tier: string): string | null => tiers.find((t) => t.tier === tier)?.values[0] ?? null;
  const first = one("first");
  const second = one("second");
  const third = one("third");
  if (first === null || second === null || third === null) return null;
  const many = (tier: string): string[] => tiers.find((t) => t.tier === tier)?.values ?? [];
  return { first, second, third, starter: many(group), consolation: many("consolation") };
}

/** Allowed tries per number before giving up: a random source stuck on repeats is a bug and must show, not loop forever. */
const MAX_TRIES = 1000;

/** A random card with the same shape as `like` (same number of starter and consolation prizes), so its size never gives it away. No number repeats inside the card or matches any number in `avoid`. */
export function randomCard(like: FourDCard, randomInt: RandomInt, avoid: Iterable<string> = []): FourDCard {
  const used = new Set<string>(avoid);
  const next = (): string => {
    for (let i = 0; i < MAX_TRIES; i++) {
      const value = pad4(randomInt(10000));
      if (!used.has(value)) {
        used.add(value);
        return value;
      }
    }
    throw new Error("randomCard: the random source kept repeating numbers");
  };
  const first = next();
  const second = next();
  const third = next();
  return { first, second, third, starter: like.starter.map(() => next()), consolation: like.consolation.map(() => next()) };
}

const cardValues = (c: FourDCard): string[] => [c.first, c.second, c.third, ...c.starter, ...c.consolation];

export type SpotRound = { cards: FourDCard[]; answer: number };

/** One Spot the Real Draw round: the real card plus `decoys` random cards, with the real card at a random place. Decoys never share a number with the real card or each other. */
export function spotRound(real: FourDCard, randomInt: RandomInt, decoys = 3): SpotRound {
  const avoid = new Set(cardValues(real));
  const fakes: FourDCard[] = [];
  for (let i = 0; i < decoys; i++) {
    const card = randomCard(real, randomInt, avoid);
    cardValues(card).forEach((v) => avoid.add(v));
    fakes.push(card);
  }
  const answer = randomInt(decoys + 1);
  const cards = [...fakes.slice(0, answer), real, ...fakes.slice(answer)];
  return { cards, answer };
}

/** Chance of picking the real card by luck alone, as a percentage (25 with three decoys). */
export const spotChancePct = (decoys = 3): number => 100 / (decoys + 1);

/** The Games page tabs, in tab order. The first is the one a plain /play address opens. */
export const GAME_TABS = ["replay", "spot", "birthday"] as const;
export type GameTab = (typeof GAME_TABS)[number];
/** The tab named in ?g=, or the first tab for a missing or unknown name. */
export const gameTabFrom = (value: string | undefined): GameTab => GAME_TABS.find((x) => x === value) ?? GAME_TABS[0];

/** The Games page: Play (next draw and bonus picks), Scoreboard (bots, leaderboard, badges), My results, and the three practice games. */
export const TOP_TABS = ["play", "scoreboard", "results", "practice"] as const;
export type TopTab = (typeof TOP_TABS)[number];

/** Links from version 0.0.42, when each calling game had its own tab, still open the matching new tab. */
const LEGACY_TOP: Record<string, TopTab> = { next: "play", digit: "play", bots: "scoreboard", league: "scoreboard", calls: "results" };

/**
 * Reads ?g= and ?p=. An old link such as ?g=spot opens Practice on that game, and ?g=bots opens the Scoreboard.
 * Anything unknown opens Play.
 */
export function playViewFrom(g: string | undefined, p?: string | undefined): { top: TopTab; practice: GameTab } {
  const top = TOP_TABS.find((x) => x === g);
  if (top) return { top, practice: gameTabFrom(p) };
  const legacy = g !== undefined && Object.prototype.hasOwnProperty.call(LEGACY_TOP, g) ? LEGACY_TOP[g] : undefined;
  if (legacy) return { top: legacy, practice: gameTabFrom(p) };
  const old = GAME_TABS.find((x) => x === g);
  return old ? { top: "practice", practice: old } : { top: "play", practice: gameTabFrom(p) };
}
