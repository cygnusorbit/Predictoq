import { assessGame } from "@/lib/lottery/freshness";
import type { GameCode } from "@/lib/lottery/normalize";
import { getArchiveCount, getDrawCount, getRecentDraws } from "@/lib/lottery/read";
import type { DrawView } from "@/lib/lottery/view";

/** `staleDays`: days since the newest stored draw when that is older than the game's normal gap (a newer draw should exist by now), otherwise null. */
export type GameCard = { code: GameCode; latest: DrawView | undefined; count: number; archive: number; staleDays: number | null };

/** The latest draw, the draw count and the archive count of each game: the data of one card on the home page and the Lottery page. */
export async function getGameCards(games: GameCode[]): Promise<GameCard[]> {
  const now = new Date();
  return Promise.all(
    games.map(async (code) => {
      const latest = (await getRecentDraws(code, 1))[0];
      const fresh = assessGame(code, latest ? [{ drawKey: latest.drawKey, drawDate: latest.drawDate }] : [], now);
      return { code, latest, count: await getDrawCount(code), archive: await getArchiveCount(code), staleDays: fresh.overdue ? fresh.daysSince : null };
    }),
  );
}
