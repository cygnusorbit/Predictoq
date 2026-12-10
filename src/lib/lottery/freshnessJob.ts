import { assessGame, formatFreshnessNote } from "@/lib/lottery/freshness";
import { getFreshnessRows } from "@/lib/lottery/read";
import type { GameCode } from "@/lib/lottery/normalize";

/** Games still being drawn. Magnum Powerball ended in 2018, so it is never checked. */
const GAMES: GameCode[] = ["sg_toto", "sg_4d", "th_glo", "my_magnum_4d", "my_magnum_life"];

/** One line for the daily note about how current the lottery data is. Never throws: it must not hide the data result. */
export async function runFreshnessJob(now: Date = new Date()): Promise<string> {
  try {
    const items = [];
    for (const code of GAMES) items.push(assessGame(code, await getFreshnessRows(code), now));
    return formatFreshnessNote(items);
  } catch {
    return "Lottery data: check could not run.";
  }
}
