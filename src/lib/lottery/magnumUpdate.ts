/**
 * Daily update of Magnum 4D results. Reads the last 30 days from the operator's own results service
 * (not only the newest draw), so a missed day is filled in on the next run. Safe to run again: stored draws are skipped.
 * Never throws: the daily job must not be stopped by a Malaysia problem. It returns one line for the daily note.
 */
import type { DrawInput } from "@/lib/lottery/normalize";
import { normalizeMagnumAll, type MagnumRaw } from "@/lib/lottery/magnum";
import { addLotteryDraws, type AddReport } from "@/lib/lottery/store";

export const MAGNUM_BASE = "https://www.magnum4d.my";
const USER_AGENT = "Predictoq-research/0.1 (daily check of public results)";
const DAY_MS = 86_400_000;
/** Magnum draws about three times a week, so more than this many days without a new draw needs a look. */
export const MAGNUM_MAX_QUIET_DAYS = 5;

const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

/** Address of the operator's "draws between two dates" list. Newest first, at most `limit` rows. */
export function recentDrawsUrl(now: Date, days = 30, limit = 60): string {
  return `${MAGNUM_BASE}/results/past/between-dates/${isoDay(new Date(now.getTime() - days * DAY_MS))}/${isoDay(now)}/${limit}`;
}

export async function fetchRecentMagnum(now: Date, fetchImpl: typeof fetch = fetch): Promise<MagnumRaw[]> {
  const res = await fetchImpl(recentDrawsUrl(now), {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new Error("the answer is not a list of draws");
  return data as MagnumRaw[];
}

export type MagnumUpdateDeps = {
  fetchImpl?: typeof fetch;
  add?: (inputs: DrawInput[], collectedAt?: string) => Promise<AddReport>;
};

/** One line for the daily note. */
export function formatMagnumNote(latest: string | null, now: Date, added: number, errors: number, conflicts: number): string {
  if (latest === null) return "Magnum 4D: no draws returned (CHECK the results service).";
  const daysSince = Math.floor((now.getTime() - new Date(`${latest}T00:00:00Z`).getTime()) / DAY_MS);
  const flags = [daysSince > MAGNUM_MAX_QUIET_DAYS ? `OVERDUE, ${daysSince} days old` : "ok"];
  if (errors > 0) flags.push(`${errors} draw(s) rejected by the checks`);
  if (conflicts > 0) flags.push(`${conflicts} stored draw(s) disagree, not changed`);
  return `Magnum 4D: latest ${latest} (${flags.join("; ")}), ${added} new draw record(s) stored.`;
}

export async function runMagnumUpdate(now: Date = new Date(), deps: MagnumUpdateDeps = {}): Promise<string> {
  try {
    const rows = await fetchRecentMagnum(now, deps.fetchImpl);
    const { draws, errors } = normalizeMagnumAll(rows);
    const add = deps.add ?? addLotteryDraws;
    const report: AddReport = draws.length > 0 ? await add(draws, now.toISOString()) : { added: 0, skipped: 0, conflicts: [] };
    const latest = draws.filter((d) => d.gameCode === "my_magnum_4d").map((d) => d.drawDate).sort().pop() ?? null;
    return formatMagnumNote(latest, now, report.added, errors.length, report.conflicts.length);
  } catch (err) {
    return `Magnum 4D: update failed (${err instanceof Error ? err.message : "unknown error"}).`;
  }
}
