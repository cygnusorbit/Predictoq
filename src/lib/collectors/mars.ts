import { httpGet, SourceUnavailable } from "@/lib/http";
import type { ObservationInput } from "@/lib/store";
import type { MarsSeriesConfig } from "@/lib/seriesConfig";
import type { Collector } from "@/lib/collectors/types";

export type MarsCollectorOptions = {
  apiKey: string;
  seriesMap: Record<string, MarsSeriesConfig>;
  fetchImpl?: typeof fetch;
  /** Days to look back from `now`. Default 14. */
  lookbackDays?: number;
  retryWaitMs?: number;
};

type MarsRow = Record<string, unknown>;

const BASE = "https://marsapi.ams.usda.gov/services/v1.2/reports";
/** The API limits one request to 180 days. */
const WINDOW_DAYS = 180;

const mmddyyyy = (d: Date): string =>
  `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}/${d.getUTCFullYear()}`;

/** "12/07/2026" -> "2026-12-07", or "" when it is not that shape. */
function toIsoDay(text: unknown): string {
  const m = typeof text === "string" ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text) : null;
  return m ? `${m[3]}-${m[1]}-${m[2]}` : "";
}

function parseDetailRows(text: string): MarsRow[] {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new SourceUnavailable("MARS returned a page that is not JSON");
  }
  if (!Array.isArray(body)) throw new SourceUnavailable("MARS response is not a list of sections");
  const detail = (body as { reportSection?: unknown; results?: unknown }[]).find((s) => s.reportSection === "Report Detail");
  if (!detail) return []; // no detail section: a window with no reports, not an error
  if (!Array.isArray(detail.results)) throw new SourceUnavailable("MARS detail section has no rows");
  return detail.results as MarsRow[];
}

export function createMarsCollector(opts: MarsCollectorOptions): Collector {
  const auth = `Basic ${Buffer.from(`${opts.apiKey}:`).toString("base64")}`;

  return {
    code: "usda_ams",
    async collect(now: Date): Promise<ObservationInput[]> {
      const out: ObservationInput[] = [];
      const collectedAt = now.toISOString();
      const first = new Date(now.getTime() - (opts.lookbackDays ?? 14) * 86_400_000);

      for (const [seriesCode, cfg] of Object.entries(opts.seriesMap)) {
        const seen = new Set<string>();
        for (let from = first; from <= now; from = new Date(from.getTime() + WINDOW_DAYS * 86_400_000)) {
          const to = new Date(Math.min(from.getTime() + (WINDOW_DAYS - 1) * 86_400_000, now.getTime()));
          const url = `${BASE}/${cfg.reportId}?q=report_begin_date=${mmddyyyy(from)}:${mmddyyyy(to)}&allSections=true`;
          const text = await httpGet(url, { headers: { Authorization: auth }, fetchImpl: opts.fetchImpl, waitMs: opts.retryWaitMs });
          for (const row of parseDetailRows(text)) {
            if (row.commodity !== cfg.commodity) continue;
            if (!Object.entries(cfg.filters).every(([field, want]) => row[field] === want)) continue;
            const day = toIsoDay(row.report_date);
            const value = typeof row[cfg.valueField] === "number" ? (row[cfg.valueField] as number) : NaN;
            if (day === "" || seen.has(day) || !Number.isFinite(value)) continue;
            seen.add(day);
            out.push({ seriesCode, obsDate: day, value, sourceCode: "usda_ams", collectedAt });
          }
        }
      }
      return out;
    },
  };
}
