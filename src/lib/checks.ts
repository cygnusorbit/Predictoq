import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { dataFlags, observations, series, sources } from "@/lib/db/schema";
import { addDays, isExpectedDay } from "@/lib/tradingCalendar";
import { assertSafePageUrl } from "@/lib/store";
import { toDbTime } from "@/lib/time";

const DEFAULT_JUMP_PCT = 20;

async function observedDates(seriesCode: string): Promise<{ obsDate: string; value: number }[]> {
  const rows = await getDb()
    .select({ obsDate: observations.obsDate, value: observations.value })
    .from(observations)
    .innerJoin(series, eq(series.id, observations.seriesId))
    .where(eq(series.code, seriesCode))
    .orderBy(asc(observations.obsDate));
  return rows.map((r) => ({ obsDate: r.obsDate, value: Number(r.value) }));
}

/** Expected days between from and to (inclusive) that have no stored value. */
export async function findGaps(
  seriesCode: string,
  from: string,
  to: string,
  holidays?: string[],
): Promise<string[]> {
  const have = new Set((await observedDates(seriesCode)).map((r) => r.obsDate));
  const gaps: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (isExpectedDay(seriesCode, d, holidays) && !have.has(d)) gaps.push(d);
  }
  return gaps;
}

/** Dates where the value moved more than maxPct percent from the previous stored day. */
export async function findJumps(seriesCode: string, maxPct: number = DEFAULT_JUMP_PCT): Promise<string[]> {
  const rows = await observedDates(seriesCode);
  const jumps: string[] = [];
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1]!;
    const cur = rows[i]!;
    if (prev.value === 0) continue;
    const pct = (Math.abs(cur.value - prev.value) / Math.abs(prev.value)) * 100;
    if (pct > maxPct) jumps.push(cur.obsDate);
  }
  return jumps;
}

/** Source codes whose pageUrl is not a valid https link without a key. */
export async function findBadLinks(): Promise<string[]> {
  const all = await getDb().select({ code: sources.code, pageUrl: sources.pageUrl }).from(sources);
  const bad: string[] = [];
  for (const s of all) {
    try {
      assertSafePageUrl(s.pageUrl);
    } catch {
      bad.push(s.code);
    }
  }
  return bad;
}

type NewFlag = { seriesId: number | null; obsDate: string | null; kind: string; detail: string };

async function addFlagOnce(flag: NewFlag): Promise<boolean> {
  const db = getDb();
  const existing = await db
    .select({ id: dataFlags.id })
    .from(dataFlags)
    .where(
      and(
        eq(dataFlags.kind, flag.kind),
        flag.seriesId === null ? isNull(dataFlags.seriesId) : eq(dataFlags.seriesId, flag.seriesId),
        flag.obsDate === null ? isNull(dataFlags.obsDate) : eq(dataFlags.obsDate, flag.obsDate),
        eq(dataFlags.detail, flag.detail),
      ),
    )
    .limit(1);
  if (existing.length > 0) return false;
  await db.insert(dataFlags).values({ ...flag, createdAt: toDbTime(new Date().toISOString()) });
  return true;
}

/**
 * Writes gap, jump and badlink flags once each. Returns how many new flags were added.
 * Gaps and jumps are only looked at in the most recent `recentDays` days (default 21):
 * the checks exist to catch new collection problems, and imported history has real
 * holidays and real market shocks that are not errors.
 */
export async function recordFlags(
  seriesCode: string,
  opts: { maxJumpPct?: number; recentDays?: number } = {},
): Promise<number> {
  const [serie] = await getDb().select().from(series).where(eq(series.code, seriesCode)).limit(1);
  let added = 0;

  if (serie) {
    const rows = await observedDates(seriesCode);
    const first = rows[0]?.obsDate;
    const last = rows[rows.length - 1]?.obsDate;
    const from = first && last ? (addDays(last, -(opts.recentDays ?? 21)) > first ? addDays(last, -(opts.recentDays ?? 21)) : first) : undefined;
    if (first && last && from) {
      for (const d of await findGaps(seriesCode, from, last)) {
        if (await addFlagOnce({ seriesId: serie.id, obsDate: d, kind: "gap", detail: "missing expected day" })) added++;
      }
    }
    for (const d of (await findJumps(seriesCode, opts.maxJumpPct ?? DEFAULT_JUMP_PCT)).filter((j) => !from || j >= from)) {
      if (await addFlagOnce({ seriesId: serie.id, obsDate: d, kind: "jump", detail: "large move from previous day" })) added++;
    }
  }

  for (const code of await findBadLinks()) {
    if (await addFlagOnce({ seriesId: null, obsDate: null, kind: "badlink", detail: code })) added++;
  }
  return added;
}
