import type { GameCode, GoldGameCode, MagnumGameCode } from "@/lib/lottery/normalize";

export type CountrySlug = "sg" | "th" | "my";
export type Country = { slug: CountrySlug; games: GameCode[] };

export const COUNTRIES: Country[] = [
  { slug: "sg", games: ["sg_toto", "sg_4d"] },
  { slug: "th", games: ["th_glo"] },
  { slug: "my", games: ["my_magnum_4d", "my_magnum_mgold", "my_magnum_jackpot_gold", "my_magnum_life", "my_magnum_powerball"] },
];

export const ALL_GAMES: GameCode[] = ["sg_toto", "sg_4d", "th_glo", "my_magnum_4d", "my_magnum_mgold", "my_magnum_jackpot_gold", "my_magnum_life", "my_magnum_powerball"];

/** mgold and 4D Jackpot Gold read the Magnum 4D draws that include them (no draws of their own are stored). */
export const GOLD_GAMES: GoldGameCode[] = ["my_magnum_mgold", "my_magnum_jackpot_gold"];
export const isGoldGame = (code: GameCode): code is GoldGameCode => (GOLD_GAMES as GameCode[]).includes(code);
/** The game whose stored draws a game is read from: itself, except the two gold games. */
export const sourceGameOf = (code: GameCode): GameCode => (isGoldGame(code) ? ("my_magnum_4d" satisfies MagnumGameCode) : code);

/** Flag emoji for a two-letter country code (each letter becomes a regional indicator symbol). */
export function flagEmoji(code: string): string {
  const letters = code.toLowerCase();
  if (!/^[a-z]{2}$/.test(letters)) return "";
  return String.fromCodePoint(...[...letters].map((c) => 0x1f1e6 + c.charCodeAt(0) - 97));
}

/** Admin switch per game (Settings > Lottery > Lottery games). Stored under this key; a missing value means on. */
export const gameSettingKey = (code: GameCode): string => `lottery.game.${code}`;

/** Stored status of a draw: official results, or a third-party archive kept apart from them. */
export const DRAW_STATUS = { official: "verified", archive: "third_party" } as const;
/** Games that can hold a third-party archive. The Thai archive (huayreview.net) stays under the Thai Government Lottery. */
export const ARCHIVE_GAMES: GameCode[] = ["th_glo"];
/** Games that are no longer drawn: their results stay as history and are labelled as ended everywhere. */
export const ENDED_GAMES: GameCode[] = ["my_magnum_powerball"];
export const isEndedGame = (code: string): boolean => ENDED_GAMES.some((g) => g === code);
/** Where each archive comes from and its licence. CC BY needs this credit wherever the archive draws are shown. */
export const ARCHIVE_SOURCES: Partial<Record<GameCode, { name: string; url: string; licence: string; licenceUrl: string }>> = {
  th_glo: { name: "huayreview.net", url: "https://huayreview.net/stats/ten-year-data/", licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" },
};
/** Admin switch per archive game (Settings > Lottery > Lottery data). A missing value means off: the archive stays apart. */
export const archiveSettingKey = (code: GameCode): string => `lottery.archive.${code}`;
/** Statuses that count in pages and statistics. The archive joins only for an archive game whose switch is exactly "1". */
export const countedStatuses = (code: GameCode, archiveSwitch: string | undefined): string[] =>
  ARCHIVE_GAMES.includes(code) && archiveSwitch === "1" ? [DRAW_STATUS.official, DRAW_STATUS.archive] : [DRAW_STATUS.official];

export type GameAccess = "on" | "preview" | "off";

/** "on" for everyone, "preview" for a signed-in team member while the game is switched off, otherwise "off". */
export function gameAccessOf(value: string | undefined, signedIn: boolean): GameAccess {
  if (value !== "0") return "on";
  return signedIn ? "preview" : "off";
}

export const COUNTRY_OF: Record<GameCode, CountrySlug> = {
  sg_toto: "sg",
  sg_4d: "sg",
  th_glo: "th",
  my_magnum_4d: "my",
  my_magnum_mgold: "my",
  my_magnum_jackpot_gold: "my",
  my_magnum_life: "my",
  my_magnum_powerball: "my",
};

/** Short names used in addresses: /lottery/sg?game=toto. Each one is unique across all games, because pages that list every game look a game up by this name alone. */
export const GAME_SLUG: Record<GameCode, string> = {
  sg_toto: "toto",
  sg_4d: "4d",
  th_glo: "glo",
  my_magnum_4d: "magnum-4d",
  my_magnum_mgold: "magnum-mgold",
  my_magnum_jackpot_gold: "magnum-jackpot-gold",
  my_magnum_life: "magnum-life",
  my_magnum_powerball: "magnum-powerball",
};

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
  my_magnum_4d: { name: "Magnum 4D", url: "https://www.magnum4d.my/results/draw-results" },
  my_magnum_mgold: { name: "Magnum 4D", url: "https://www.magnum4d.my/results/draw-results" },
  my_magnum_jackpot_gold: { name: "Magnum 4D", url: "https://www.magnum4d.my/results/draw-results" },
  my_magnum_life: { name: "Magnum 4D", url: "https://www.magnum4d.my/results/draw-results" },
  my_magnum_powerball: { name: "Magnum 4D", url: "https://www.magnum4d.my/results/draw-results" },
};

/** Chance of the headline win in each game: 1 in this number. A game with no figure here shows no chance note, because its odds are not confirmed. */
export const CHANCE_ONE_IN: Partial<Record<GameCode, number>> = {
  sg_toto: 13_983_816, // all six of 49
  sg_4d: 10_000, // a first prize number
  th_glo: 1_000_000, // the first prize number
  my_magnum_4d: 10_000, // a first prize number
  my_magnum_life: 30_260_340, // all eight main numbers of 36 (the Grand Prize): 36 choose 8
};

/** Games that draw four-digit numbers: first, second and third prize, one more group, and ten consolation numbers. */
export const FOUR_D_GAMES: GameCode[] = ["sg_4d", "my_magnum_4d"];
export const isFourD = (code: GameCode): boolean => FOUR_D_GAMES.includes(code);
/** 4D games with a Games page (/lottery/game/<code>/play). Add a 4D game here to give it the page. */
export const PLAY_GAMES: GameCode[] = ["sg_4d"];
export const hasGames = (code: GameCode): boolean => PLAY_GAMES.includes(code);

/** Singapore calls the group after third prize "starter", Magnum calls it "special". Draws are stored under those names. */
export const fourDGroup = (code: GameCode): "starter" | "special" => (code === "my_magnum_4d" ? "special" : "starter");

/** Picks are made for the Singapore and Thai games. Malaysia shows results, history and search only (owner decision, 2026-12-10). */
export const hasPicks = (code: GameCode): boolean => COUNTRY_OF[code] !== "my";
export const PICK_GAMES: GameCode[] = ALL_GAMES.filter(hasPicks);

/** Games drawn as a set of numbers from 1 to `of`: `pick` main numbers and `bonus` more under the stored tier `bonusTier`. */
export type NumberRule = { pick: number; of: number; bonus: number; bonusTier: "additional" | "bonus" };
export const NUMBER_GAMES: Partial<Record<GameCode, NumberRule>> = {
  sg_toto: { pick: 6, of: 49, bonus: 1, bonusTier: "additional" },
  my_magnum_life: { pick: 8, of: 36, bonus: 2, bonusTier: "bonus" },
};
export const numberGame = (code: GameCode): NumberRule | undefined => NUMBER_GAMES[code];
