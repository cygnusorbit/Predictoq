/**
 * Automatic update of Singapore Pools TOTO and 4D results, read from the official result pages (the ones the one-time
 * archive collector used). Each draw has a running number, so the update asks for the number after the newest stored one
 * and stops at the first number that is not published yet. Safe to run again: stored draws are skipped.
 * Never throws: the daily job must not stop for a Singapore problem. It returns one line for the daily note.
 */
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { lotteryDraws, lotteryGames } from "@/lib/db/schema";
import { normalize4d, normalizeAll, normalizeToto, type DrawInput, type FourDRaw, type TotoRaw } from "@/lib/lottery/normalize";
import { addLotteryDraws, type AddReport } from "@/lib/lottery/store";
import { DRAW_STATUS } from "@/lib/lottery/countries";

export const SG_BASE = "https://www.singaporepools.com.sg/en/product/Pages/";
const USER_AGENT = "Predictoq-research/0.1 (daily check of public results)";
const DAY_MS = 86_400_000;
/** Never ask for more draws than this per game in one run: a bad answer must not turn into a long crawl. */
const MAX_DRAWS_PER_GAME = 5;

export type SgGame = "sg_toto" | "sg_4d";
type Latest = { number: number; date: string } | null;

/**
 * TOTO is drawn Monday and Thursday (gaps of 3 or 4 days); 4D on Wednesday, Saturday and Sunday (gaps of 1 to 3 days).
 * `quiet` = days after a draw in which the next one cannot exist, `overdue` = more days than any normal gap.
 */
export const SG_RULES: Record<SgGame, { label: string; page: string; quiet: number; overdue: number }> = {
  sg_toto: { label: "TOTO", page: "toto_results.aspx", quiet: 2, overdue: 5 },
  sg_4d: { label: "4D", page: "4d_results.aspx", quiet: 0, overdue: 4 },
};

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
const daysBetween = (from: string, to: Date): number => Math.floor((to.getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS);
const clean = (s: string): string => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const first = (re: RegExp, text: string): string | undefined => re.exec(text)?.[1];

/** Every 4D draw found in a page (the page can list more than one). The site writes single-quoted attributes. */
export function parse4dPage(html: string): FourDRaw[] {
  const out: FourDRaw[] = [];
  for (const block of html.replace(/'/g, '"').split('<div class="tables-wrap">').slice(1)) {
    const date = first(/class="drawDate">([^<]*)</, block);
    const no = first(/class="drawNumber">\s*Draw No\.\s*(\d+)/, block);
    if (!date || !no) continue;
    const one = (c: string): string | undefined => first(new RegExp(`class="${c}">\\s*(\\d{4})\\s*<`), block);
    const list = (c: string): string[] => {
      const body = first(new RegExp(`class="${c}">([\\s\\S]*?)</tbody>`), block);
      return body ? (body.match(/<td>\s*(\d{4})\s*<\/td>/g) ?? []).map(clean) : [];
    };
    out.push({
      drawNumber: Number(no), date: clean(date),
      first: one("tdFirstPrize"), second: one("tdSecondPrize"), third: one("tdThirdPrize"),
      starter: list("tbodyStarterPrizes"), consolation: list("tbodyConsolationPrizes"),
    });
  }
  return out;
}

/** The TOTO draw on a result page, or none when the page shows no draw. */
export function parseTotoPage(html: string): TotoRaw[] {
  const h = html.replace(/'/g, '"');
  const date = first(/class="drawDate">([^<]*)</, h);
  const no = first(/class="drawNumber">\s*Draw No\.\s*(\d+)/, h);
  if (!date || !no) return [];
  const numbers = [1, 2, 3, 4, 5, 6].map((i) => Number(first(new RegExp(`class="win${i}">\\s*(\\d+)\\s*<`), h)));
  const additional = Number(first(/class="additional">\s*(\d+)\s*</, h));
  const jackpot = clean(first(/class="jackpotPrize">([^<]*)</, h) ?? "");
  const table = /tableWinningShares[\s\S]*?<\/table>/.exec(h)?.[0] ?? "";
  const groups: NonNullable<TotoRaw["groups"]> = [];
  for (const row of table.split("<tr>").slice(1)) {
    const tds = (row.match(/<td[^>]*>[\s\S]*?<\/td>/g) ?? []).map(clean);
    if (tds.length === 3 && /^Group \d/.test(tds[0] ?? "")) groups.push({ group: tds[0] ?? "", amount: tds[1], shares: tds[2] });
  }
  return [{ drawNumber: Number(no), date: clean(date), numbers, additional, jackpot, groups }];
}

export async function fetchSgPage(game: SgGame, drawNumber: number, fetchImpl: typeof fetch = fetch): Promise<string> {
  const url = `${SG_BASE}${SG_RULES[game].page}?sppl=${encodeURIComponent(Buffer.from(`DrawNumber=${drawNumber}`).toString("base64"))}`;
  const res = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** The numbered draw, or null when the site has no such draw yet. */
export async function fetchSgDraw(game: SgGame, drawNumber: number, fetchImpl: typeof fetch = fetch): Promise<TotoRaw | FourDRaw | null> {
  const html = await fetchSgPage(game, drawNumber, fetchImpl);
  const rows: Array<TotoRaw | FourDRaw> = game === "sg_toto" ? parseTotoPage(html) : parse4dPage(html);
  return rows.find((r) => r.drawNumber === drawNumber) ?? null;
}

export type SingaporeUpdateDeps = {
  fetchImpl?: typeof fetch;
  add?: (inputs: DrawInput[], collectedAt?: string) => Promise<AddReport>;
  /** Number and date of the newest stored official draw of a game, or null when none is stored. */
  latestStored?: (game: SgGame) => Promise<Latest>;
  /** Pause between requests, in milliseconds. */
  delayMs?: number;
};

const defaultLatest = async (game: SgGame): Promise<Latest> => {
  const [row] = await getDb()
    .select({ n: sql<number | null>`max(cast(${lotteryDraws.drawKey} as unsigned))`, date: sql<string | null>`max(${lotteryDraws.drawDate})` })
    .from(lotteryDraws)
    .innerJoin(lotteryGames, eq(lotteryGames.id, lotteryDraws.gameId))
    .where(and(eq(lotteryGames.code, game), eq(lotteryDraws.status, DRAW_STATUS.official)));
  return row?.n != null && row.date ? { number: Number(row.n), date: String(row.date).slice(0, 10) } : null;
};
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

/** One line per game for the daily note. */
export function formatSingaporeNote(game: SgGame, latest: string | null, now: Date, added: number, errors: number, conflicts: number): string {
  const { label, overdue } = SG_RULES[game];
  if (latest === null) return `Singapore ${label}: no draws stored (CHECK the import).`;
  const daysSince = daysBetween(latest, now);
  const flags = [daysSince > overdue ? `OVERDUE, ${daysSince} days old` : "ok"];
  if (errors > 0) flags.push(`${errors} draw(s) rejected by the checks`);
  if (conflicts > 0) flags.push(`${conflicts} stored draw(s) disagree, not changed`);
  return `Singapore ${label}: latest ${latest} (${flags.join("; ")}), ${added} new draw record(s) stored.`;
}

async function updateGame(game: SgGame, now: Date, deps: SingaporeUpdateDeps): Promise<string> {
  const { label, quiet } = SG_RULES[game];
  try {
    const fetchImpl = deps.fetchImpl ?? fetch;
    const latest = await (deps.latestStored ?? defaultLatest)(game);
    if (latest === null) return formatSingaporeNote(game, null, now, 0, 0, 0);
    if (daysBetween(latest.date, now) <= quiet) return formatSingaporeNote(game, latest.date, now, 0, 0, 0);

    const rows: Array<TotoRaw | FourDRaw> = [];
    for (let n = latest.number + 1; n <= latest.number + MAX_DRAWS_PER_GAME; n++) {
      const row = await fetchSgDraw(game, n, fetchImpl);
      if (!row) break; // not published yet
      rows.push(row);
      await sleep(deps.delayMs ?? 2500);
    }
    const { draws, errors } =
      game === "sg_toto"
        ? normalizeAll<TotoRaw>(rows as TotoRaw[], normalizeToto)
        : normalizeAll<FourDRaw>(rows as FourDRaw[], normalize4d);
    const add = deps.add ?? addLotteryDraws;
    const report: AddReport = draws.length > 0 ? await add(draws, now.toISOString()) : { added: 0, skipped: 0, conflicts: [] };
    const newest = draws.map((d) => d.drawDate).sort().pop() ?? latest.date;
    return formatSingaporeNote(game, newest, now, report.added, errors.length, report.conflicts.length);
  } catch (err) {
    return `Singapore ${label}: update failed (${err instanceof Error ? err.message : "unknown error"}).`;
  }
}

/** TOTO and 4D, one note line each. Never throws. */
export async function runSingaporeUpdate(now: Date = new Date(), deps: SingaporeUpdateDeps = {}): Promise<string> {
  const toto = await updateGame("sg_toto", now, deps);
  const fourD = await updateGame("sg_4d", now, deps);
  return `${toto}\n${fourD}`;
}
