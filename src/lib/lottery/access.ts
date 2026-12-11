import { getCurrentUser } from "@/lib/auth/current";
import { ALL_GAMES, gameAccessOf, gameSettingKey, type GameAccess } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";
import { getSettingValues } from "@/lib/settings";

/** "on" for everyone, "preview" for a signed-in team member while the module is off, otherwise "off". */
export async function lotteryAccess(): Promise<"on" | "preview" | "off"> {
  const s = await getSettingValues();
  if (s["modules.lottery"] === "1") return "on";
  return (await getCurrentUser()) !== null ? "preview" : "off";
}

/** Per-game switch from Settings > Lottery > Lottery games, for every game at once. */
export async function gameAccessAll(): Promise<Record<GameCode, GameAccess>> {
  const [s, user] = await Promise.all([getSettingValues(), getCurrentUser()]);
  const signedIn = user !== null;
  return Object.fromEntries(ALL_GAMES.map((g) => [g, gameAccessOf(s[gameSettingKey(g)], signedIn)])) as Record<GameCode, GameAccess>;
}

export async function gameAccess(code: GameCode): Promise<GameAccess> {
  return (await gameAccessAll())[code];
}
