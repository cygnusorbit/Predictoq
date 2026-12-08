import { httpGet, SourceUnavailable } from "@/lib/http";
import type { ObservationInput } from "@/lib/store";
import type { NassSeriesConfig } from "@/lib/seriesConfig";
import type { Collector } from "@/lib/collectors/types";

export type NassCollectorOptions = {
  apiKey: string;
  seriesMap: Record<string, NassSeriesConfig>;
  fetchImpl?: typeof fetch;
  /** How many calendar years back to ask for, counting the current one. Default 2 (covers the season change). */
  years?: number;
  retryWaitMs?: number;
};

type NassRow = { week_ending?: unknown; Value?: unknown };

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

function buildUrl(cfg: NassSeriesConfig, apiKey: string, firstYear: number): string {
  const q = new URLSearchParams({
    key: apiKey,
    source_desc: "SURVEY",
    agg_level_desc: "NATIONAL",
    freq_desc: "WEEKLY",
    commodity_desc: cfg.commodity,
    short_desc: cfg.shortDesc,
    year__GE: String(firstYear),
    format: "JSON",
  });
  return `https://quickstats.nass.usda.gov/api/api_GET/?${q.toString()}`;
}

function parseBody(text: string): NassRow[] {
  let body: { data?: unknown; error?: unknown };
  try {
    body = JSON.parse(text) as { data?: unknown; error?: unknown };
  } catch {
    throw new SourceUnavailable("NASS returned a page that is not JSON");
  }
  if (body.error !== undefined) throw new SourceUnavailable("NASS returned an error response");
  if (!Array.isArray(body.data)) throw new SourceUnavailable("NASS response has no data");
  return body.data as NassRow[];
}

/** NASS writes numbers as text, sometimes with commas, and uses "(D)" etc. for withheld values. */
function toNumber(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/,/g, "").trim();
  if (cleaned === "" || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

export function createNassCollector(opts: NassCollectorOptions): Collector {
  return {
    code: "usda_nass",
    async collect(now: Date): Promise<ObservationInput[]> {
      const out: ObservationInput[] = [];
      const collectedAt = now.toISOString();
      const firstYear = now.getUTCFullYear() - ((opts.years ?? 2) - 1);

      for (const [seriesCode, cfg] of Object.entries(opts.seriesMap)) {
        const text = await httpGet(buildUrl(cfg, opts.apiKey, firstYear), {
          fetchImpl: opts.fetchImpl,
          waitMs: opts.retryWaitMs,
        });
        const seen = new Set<string>();
        for (const row of parseBody(text)) {
          const day = typeof row.week_ending === "string" ? row.week_ending : "";
          if (!DAY_FORMAT.test(day) || seen.has(day)) continue;
          const value = toNumber(row.Value);
          if (value === null) continue;
          seen.add(day);
          out.push({ seriesCode, obsDate: day, value, sourceCode: "usda_nass", collectedAt });
        }
      }
      return out;
    },
  };
}
