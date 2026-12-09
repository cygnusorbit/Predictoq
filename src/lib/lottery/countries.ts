import type { GameCode } from "@/lib/lottery/normalize";

export type Country = { slug: "sg" | "th"; games: GameCode[] };

export const COUNTRIES: Country[] = [
  { slug: "sg", games: ["sg_toto", "sg_4d"] },
  { slug: "th", games: ["th_glo"] },
];

export const ALL_GAMES: GameCode[] = ["sg_toto", "sg_4d", "th_glo"];

export const COUNTRY_OF: Record<GameCode, "sg" | "th"> = { sg_toto: "sg", sg_4d: "sg", th_glo: "th" };

/** Short names used in addresses: /lottery/sg?game=toto */
export const GAME_SLUG: Record<GameCode, string> = { sg_toto: "toto", sg_4d: "4d", th_glo: "glo" };

export function findCountry(slug: string): Country | undefined {
  return COUNTRIES.find((c) => c.slug === slug);
}

/** Accepts a game code ("sg_toto") or its short name ("toto"). */
export function gameFromParam(value: string | undefined): GameCode | undefined {
  return ALL_GAMES.find((g) => g === value || GAME_SLUG[g] === value);
}

/** The official page each game's results come from. */
export const SOURCES: Record<GameCode, { name: string; url: string }> = {
  sg_toto: { name: "Singapore Pools", url: "https://www.singaporepools.com.sg/en/product/pages/toto_results.aspx" },
  sg_4d: { name: "Singapore Pools", url: "https://www.singaporepools.com.sg/en/product/pages/4d_results.aspx" },
  th_glo: { name: "Government Lottery Office (GLO)", url: "https://www.glo.or.th/" },
};

/** Chance of the headline win in each game: 1 in this number. */
export const CHANCE_ONE_IN: Record<GameCode, number> = {
  sg_toto: 13_983_816, // all six of 49
  sg_4d: 10_000, // a first prize number
  th_glo: 1_000_000, // the first prize number
};
