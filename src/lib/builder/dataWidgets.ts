import { GROUPS } from "@/lib/marketFormat";
import { ALL_GAMES, numberGame } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";

/**
 * Data widgets (Phase B5): live market and lottery boxes for builder pages.
 * Pure: the choices each widget allows, shared by the editor fields and the page check.
 * The live boxes themselves are drawn on the server (src/lib/builder/live.tsx); the editor shows a placeholder.
 */
export const DATA_WIDGETS = ["MarketTable", "LotteryLatest", "NumberFrequency"] as const;
export type DataWidget = (typeof DATA_WIDGETS)[number];

export const MARKET_GROUPS = ["all", ...GROUPS] as const;
export const LOTTERY_GAMES: readonly GameCode[] = ALL_GAMES;
/** Games drawn as numbers from a pool (TOTO-like): only these have a frequency grid. */
export const FREQUENCY_GAMES: readonly GameCode[] = ALL_GAMES.filter((g) => numberGame(g) !== undefined);
export const MARKET_ROWS = { min: 1, max: 30 } as const;

/** Allowed values of each choice prop, checked before a page is saved. */
export const DATA_CHOICES: Record<DataWidget, Record<string, readonly string[]>> = {
  MarketTable: { group: MARKET_GROUPS },
  LotteryLatest: { game: LOTTERY_GAMES },
  NumberFrequency: { game: FREQUENCY_GAMES },
};

/** Rows shown by a market table: a whole number inside the allowed range (bad input falls back to the default). */
export const marketRows = (v: unknown): number => {
  const n = typeof v === "number" ? Math.round(v) : Number.NaN;
  return Number.isFinite(n) ? Math.max(MARKET_ROWS.min, Math.min(MARKET_ROWS.max, n)) : 10;
};
