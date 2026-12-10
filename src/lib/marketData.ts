import { cache } from "react";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { getLibrary } from "@/lib/library";
import { dedupeByDate, groupOf, summarize, type Group, type Point } from "@/lib/marketFormat";

export type MarketRow = {
  code: string;
  name: string;
  unit: string;
  group: Group;
  sourceName: string;
  pageUrl: string;
  schedule: string;
  latestDate: string | null;
  last: number | null;
  changePct: number | null;
  change: number | null;
  spark: number[];
};

const SPARK_POINTS = 60;

type PointRow = { code: string; obsDate: string; value: string };

async function loadPoints(): Promise<Map<string, Point[]>> {
  const [rows] = await getDb().execute(sql`
    SELECT code, obsDate, value FROM (
      SELECT se.code AS code, o.obs_date AS obsDate, o.value AS value,
             ROW_NUMBER() OVER (PARTITION BY o.series_id ORDER BY o.obs_date DESC) AS rn
      FROM observations o JOIN series se ON se.id = o.series_id
    ) t
    WHERE rn <= ${SPARK_POINTS}
    ORDER BY code, obsDate
  `);
  const byCode = new Map<string, Point[]>();
  for (const r of rows as unknown as PointRow[]) {
    const list = byCode.get(r.code) ?? [];
    list.push({ date: String(r.obsDate).slice(0, 10), value: Number(r.value) });
    byCode.set(r.code, list);
  }
  return byCode;
}

/** One row per series: latest value, move, sparkline and its official source. Cached per request. */
export const getMarketRows = cache(async (): Promise<MarketRow[]> => {
  try {
    const [library, points] = await Promise.all([getLibrary(), loadPoints()]);
    return library.map((entry) => {
      const pts = dedupeByDate(points.get(entry.seriesCode) ?? []);
      const s = summarize(pts);
      return {
        code: entry.seriesCode,
        name: entry.seriesName,
        unit: entry.unit,
        group: groupOf(entry.seriesCode),
        sourceName: entry.sourceName,
        pageUrl: entry.seriesUrl ?? entry.pageUrl,
        schedule: entry.schedule,
        latestDate: s?.latestDate ?? entry.latestObsDate,
        last: s?.last ?? null,
        changePct: s?.changePct ?? null,
        change: s?.change ?? null,
        spark: pts.map((p) => p.value),
      };
    });
  } catch {
    return [];
  }
});
