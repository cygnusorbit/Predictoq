import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { fromDbTime } from "@/lib/time";
import { EIA_FUTURES_SERIES, SERIES_PAGES } from "@/lib/seriesConfig";

export type LibraryEntry = {
  /** Official page for this exact series, when we have one. */
  seriesUrl: string | null;
  seriesCode: string;
  seriesName: string;
  unit: string;
  sourceName: string;
  pageUrl: string;
  license: string;
  schedule: string;
  timezone: string;
  latestObsDate: string | null;
  lastCollectedAt: string | null;
};

type Row = {
  seriesCode: string;
  seriesName: string;
  unit: string;
  sourceName: string;
  pageUrl: string;
  license: string;
  schedule: string;
  timezone: string;
  latestObsDate: string | null;
  lastCollectedAt: string | null;
};

/** Every series with its official source link. Sources flagged "badlink" (flag detail = source code) are hidden. */
export async function getLibrary(): Promise<LibraryEntry[]> {
  const [rows] = await getDb().execute(sql`
    SELECT se.code AS seriesCode, se.name AS seriesName, se.unit AS unit,
           so.name AS sourceName, so.page_url AS pageUrl, so.license AS license,
           so.schedule AS schedule, so.timezone AS timezone,
           MAX(o.obs_date) AS latestObsDate, MAX(o.collected_at) AS lastCollectedAt
    FROM series se
    JOIN sources so ON so.id = se.source_id
    LEFT JOIN observations o ON o.series_id = se.id
    WHERE so.code NOT IN (
      SELECT detail FROM data_flags WHERE kind = 'badlink' AND detail IS NOT NULL
    )
    GROUP BY se.id, so.id
    ORDER BY so.name, se.name
  `);
  // Research-only series (EIA futures) are licensed for private use and are never shown publicly.
  return (rows as unknown as Row[]).filter((r) => !(r.seriesCode in EIA_FUTURES_SERIES)).map((r) => ({
    ...r,
    seriesUrl: SERIES_PAGES[r.seriesCode] ?? null,
    lastCollectedAt: r.lastCollectedAt ? fromDbTime(r.lastCollectedAt) : null,
  }));
}
