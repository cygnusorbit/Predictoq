import type { GoldGameCode } from "@/lib/lottery/normalize";

/** A stretch of the 6-digit number, as [start, end) positions (0 to 6). */
export type GoldSpan = readonly [number, number];

/**
 * One group of tickets that match the draw on the same number of digits (all 6, 5, 4, 3 or 2).
 * `withGolden` is the prize when the golden number also matches, `plain` when it does not (or is not used).
 */
type GoldClass = { spans: readonly GoldSpan[]; withGolden: string; plain: string };
export type GoldRule = {
  /** True when the golden number (00 to 19) takes part (4D Jackpot Gold). */
  golden: boolean;
  /** Every prize level, best first. */
  levels: readonly string[];
  /** Groups from the most digits to the fewest. Each one contains the next. */
  classes: readonly GoldClass[];
};

/** Which stretches count for 6, 5, 4, 3 and 2 digits: the front and back of the number, plus the middle pair at 2 digits. */
const SIX: readonly GoldSpan[] = [[0, 6]];
const FIVE: readonly GoldSpan[] = [[0, 5], [1, 6]];
const FOUR: readonly GoldSpan[] = [[0, 4], [2, 6]];
const THREE: readonly GoldSpan[] = [[0, 3], [3, 6]];
const TWO: readonly GoldSpan[] = [[0, 2], [2, 4], [4, 6]];

const same = (spans: readonly GoldSpan[], level: string): GoldClass => ({ spans, withGolden: level, plain: level });

/** mgold: five prizes, all on the 6-digit number. Taken from Magnum's "Full results - mgold" page. */
const MGOLD: GoldRule = {
  golden: false,
  levels: ["first", "second", "third", "fourth", "fifth"],
  classes: [same(SIX, "first"), same(FIVE, "second"), same(FOUR, "third"), same(THREE, "fourth"), same(TWO, "fifth")],
};

/** 4D Jackpot Gold: seven prizes. The golden number only matters for Jackpot 1 and 2. Taken from Magnum's "Full results - 4D Jackpot Gold" page. */
const JACKPOT_GOLD: GoldRule = {
  golden: true,
  levels: ["jackpot1", "jackpot2", "third", "fourth", "fifth", "sixth", "seventh"],
  classes: [
    { spans: SIX, withGolden: "jackpot1", plain: "third" },
    { spans: FIVE, withGolden: "jackpot2", plain: "fourth" },
    same(FOUR, "fifth"),
    same(THREE, "sixth"),
    same(TWO, "seventh"),
  ],
};

export const goldRule = (game: GoldGameCode): GoldRule => (game === "my_magnum_mgold" ? MGOLD : JACKPOT_GOLD);

export type GoldMatch = { level: string; span: GoldSpan };

/** The best prize a ticket wins against one draw, with the stretch of digits that matched, or null when it wins nothing. */
export function matchGold(rule: GoldRule, ticket: string, ticketGolden: string | null, draw: string, drawGolden: string | null): GoldMatch | null {
  if (!/^\d{6}$/.test(ticket) || !/^\d{6}$/.test(draw)) return null;
  const goldenHit = rule.golden && ticketGolden !== null && drawGolden !== null && ticketGolden === drawGolden;
  for (const c of rule.classes) {
    const span = c.spans.find(([a, b]) => ticket.slice(a, b) === draw.slice(a, b));
    if (span) return { level: goldenHit ? c.withGolden : c.plain, span };
  }
  return null;
}

/** How many 6-digit tickets (of 1,000,000) match at least one of the stretches. Inclusion and exclusion over the stretches. */
export function ticketsMatching(spans: readonly GoldSpan[]): number {
  let total = 0;
  for (let mask = 1; mask < 1 << spans.length; mask++) {
    const covered = new Set<number>();
    let picked = 0;
    spans.forEach(([a, b], i) => {
      if (!(mask & (1 << i))) return;
      picked++;
      for (let p = a; p < b; p++) covered.add(p);
    });
    total += (picked % 2 === 1 ? 1 : -1) * 10 ** (6 - covered.size);
  }
  return total;
}

/** Chance that one random ticket (6 digits, and a golden number when used) wins each level against one draw. Zero-chance levels are included. The golden number is one of 20, all equally likely. */
export function goldChances(rule: GoldRule): Array<{ level: string; chance: number }> {
  const chance = new Map<string, number>(rule.levels.map((l) => [l, 0]));
  const add = (level: string, p: number): void => void chance.set(level, (chance.get(level) ?? 0) + p);
  let before = 0;
  for (const c of rule.classes) {
    const size = ticketsMatching(c.spans);
    const share = (size - before) / 1_000_000;
    before = size;
    if (c.withGolden === c.plain) {
      add(c.plain, share);
    } else {
      add(c.withGolden, share / 20);
      add(c.plain, (share * 19) / 20);
    }
  }
  return rule.levels.map((level) => ({ level, chance: chance.get(level) ?? 0 }));
}

export type GoldDrawNumbers = { drawKey: string; drawDate: string; number: string; golden: string | null };
export type GoldHit = { drawKey: string; drawDate: string; level: string; number: string; golden: string | null; span: GoldSpan };
export type GoldSearchResult = {
  draws: number;
  total: number;
  expected: number;
  levels: Array<{ level: string; count: number; expected: number }>;
  hits: GoldHit[];
};

/** Every draw where the ticket would have won, best prize only, in the order the draws were given. */
export function searchGold(game: GoldGameCode, draws: readonly GoldDrawNumbers[], ticket: string, ticketGolden: string | null): GoldSearchResult {
  const rule = goldRule(game);
  const hits: GoldHit[] = [];
  for (const d of draws) {
    const m = matchGold(rule, ticket, ticketGolden, d.number, d.golden);
    if (m) hits.push({ drawKey: d.drawKey, drawDate: d.drawDate, level: m.level, number: d.number, golden: d.golden, span: m.span });
  }
  const levels = goldChances(rule).map(({ level, chance }) => ({
    level,
    count: hits.filter((h) => h.level === level).length,
    expected: chance * draws.length,
  }));
  return { draws: draws.length, total: hits.length, expected: levels.reduce((s, l) => s + l.expected, 0), levels, hits };
}
