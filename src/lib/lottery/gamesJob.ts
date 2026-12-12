import { getDrawCount } from "@/lib/lottery/read";
import { lockBotEntries, scoreGames } from "@/lib/lottery/gamesStore";
import { CALL_GAMES } from "@/lib/lottery/predict";

/**
 * Daily step of the calling games: score every call and bot whose official result is now stored, then lock the bots for the
 * next open draw. Run after the results update so a draw drawn last night is scored this morning. Never throws: a problem
 * here must not hide the data collection result.
 */
export async function runGamesJob(now: Date = new Date()): Promise<string> {
  const lines: string[] = [];
  for (const game of CALL_GAMES) {
    try {
      if ((await getDrawCount(game)) === 0) {
        lines.push(`Games ${game}: no draws stored yet.`);
        continue;
      }
      const scored = await scoreGames(game, now);
      const locked = await lockBotEntries({ game, now });
      lines.push(`Games ${game}: scored ${scored}; ${locked.date ? `bots locked ${locked.locked} for ${locked.date}` : "no open draw"}.`);
    } catch (e) {
      lines.push(`Games ${game}: failed. ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return lines.join("\n");
}
