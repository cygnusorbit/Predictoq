/**
 * Automatic update of Thai Government Lottery (GLO) results, from GLO's own website service (the one its result page uses).
 * Draws happen about twice a month, so the service is only asked when the newest stored draw is old enough that a newer
 * one may exist. The official list of draw dates (periods) decides which dates to ask for, because holiday weeks move a draw.
 * Safe to run again: stored draws are skipped. Never throws: the daily job must not stop for a Thailand problem.
 * It returns one line for the daily note.
 */
import { normalizeAll, normalizeThai, type DrawInput, type ThaiRaw } from "@/lib/lottery/normalize";
import { addLotteryDraws, lotteryCounts, type AddReport } from "@/lib/lottery/store";

export const GLO_API = "https://www.glo.or.th/api/";
const USER_AGENT = "Predictoq-research/0.1 (daily check of public results)";
const DAY_MS = 86_400_000;
/** The shortest normal gap between two draws is 13 days (a 2nd moved draw, then the 15th), so a newer draw cannot exist before this. */
export const THAI_QUIET_DAYS = 12;
/** The longest normal gap is 17 days. More than this without a new draw needs a look. */
export const THAI_MAX_QUIET_DAYS = 20;
/** Never ask for more draws than this in one run: a bad answer must not turn into a long crawl. */
const MAX_DRAWS_PER_RUN = 6;

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
const daysBetween = (from: string, to: Date): number => Math.floor((to.getTime() - new Date(`${from}T00:00:00Z`).getTime()) / DAY_MS);

async function post(endpoint: string, body: unknown, fetchImpl: typeof fetch): Promise<unknown> {
  const res = await fetchImpl(GLO_API + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const resultOf = (answer: unknown): unknown => (answer as { response?: { result?: unknown } } | null)?.response?.result;

/** Official draw dates of one year, as YYYY-MM-DD. Both list types GLO offers are read (as the one-time collector did), joined without repeats. */
export async function fetchPeriodDates(year: number, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const dates = new Set<string>();
  for (const type of ["CHECKED", "BLOCKED"]) {
    const list = resultOf(await post("lottery/getPeriodsByYear", { year, type }, fetchImpl));
    if (!Array.isArray(list)) throw new Error("the list of draw dates is not a list");
    for (const p of list) {
      const d = (p as { date?: unknown } | null)?.date;
      if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) dates.add(d);
    }
  }
  return [...dates].sort();
}

/** One draw, or null when GLO has no result for that date (not drawn yet). */
export async function fetchThaiDraw(date: string, fetchImpl: typeof fetch = fetch): Promise<ThaiRaw | null> {
  const [year, month, day] = date.split("-");
  const result = resultOf(await post("checking/getLotteryResult", { date: day, month, year }, fetchImpl)) as ThaiRaw | null | undefined;
  return result && result.date === date && result.data ? result : null;
}

export type ThailandUpdateDeps = {
  fetchImpl?: typeof fetch;
  add?: (inputs: DrawInput[], collectedAt?: string) => Promise<AddReport>;
  /** Date of the newest stored official draw, or null when none is stored. */
  latestStored?: () => Promise<string | null>;
  /** Pause between requests to GLO, in milliseconds. */
  delayMs?: number;
};

/** One line for the daily note. */
export function formatThailandNote(latest: string | null, now: Date, added: number, errors: number, conflicts: number): string {
  if (latest === null) return "Thailand GLO: no draws stored (CHECK the import).";
  const daysSince = daysBetween(latest, now);
  const flags = [daysSince > THAI_MAX_QUIET_DAYS ? `OVERDUE, ${daysSince} days old` : "ok"];
  if (errors > 0) flags.push(`${errors} draw(s) rejected by the checks`);
  if (conflicts > 0) flags.push(`${conflicts} stored draw(s) disagree, not changed`);
  return `Thailand GLO: latest ${latest} (${flags.join("; ")}), ${added} new draw record(s) stored.`;
}

const defaultLatest = async (): Promise<string | null> => (await lotteryCounts()).find((g) => g.code === "th_glo")?.last ?? null;
const sleep = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

export async function runThailandUpdate(now: Date = new Date(), deps: ThailandUpdateDeps = {}): Promise<string> {
  try {
    const fetchImpl = deps.fetchImpl ?? fetch;
    const latest = await (deps.latestStored ?? defaultLatest)();
    if (latest === null) return formatThailandNote(null, now, 0, 0, 0);
    // A newer draw cannot exist yet: no request is made.
    if (daysBetween(latest, now) < THAI_QUIET_DAYS) return formatThailandNote(latest, now, 0, 0, 0);

    const today = isoDay(now);
    const dates = new Set<string>();
    for (let year = Number(latest.slice(0, 4)); year <= now.getUTCFullYear(); year++) {
      for (const d of await fetchPeriodDates(year, fetchImpl)) if (d > latest && d <= today) dates.add(d);
      await sleep(deps.delayMs ?? 1000);
    }
    const wanted = [...dates].sort().slice(0, MAX_DRAWS_PER_RUN);

    const rows: ThaiRaw[] = [];
    for (const date of wanted) {
      const row = await fetchThaiDraw(date, fetchImpl);
      if (row) rows.push(row);
      await sleep(deps.delayMs ?? 1000);
    }
    const { draws, errors } = normalizeAll<ThaiRaw>(rows, normalizeThai);
    const add = deps.add ?? addLotteryDraws;
    const report: AddReport = draws.length > 0 ? await add(draws, now.toISOString()) : { added: 0, skipped: 0, conflicts: [] };
    const newest = draws.map((d) => d.drawDate).sort().pop() ?? latest;
    return formatThailandNote(newest, now, report.added, errors.length, report.conflicts.length);
  } catch (err) {
    return `Thailand GLO: update failed (${err instanceof Error ? err.message : "unknown error"}).`;
  }
}
