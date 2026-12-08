import { httpGet, SourceUnavailable } from "@/lib/http";
import type { ObservationInput } from "@/lib/store";
import type { EiaSeriesConfig } from "@/lib/seriesConfig";
import type { Collector } from "@/lib/collectors/types";

export type EiaCollectorOptions = {
  apiKey: string;
  seriesMap: Record<string, EiaSeriesConfig>;
  fetchImpl?: typeof fetch;
  /** Days to look back from `now`. Covers late revisions. Default 14. */
  lookbackDays?: number;
  /** One-time history import: start from this date (YYYY-MM-DD) instead of the lookback. */
  startDate?: string;
  /** Rows per request. EIA allows up to 5000. */
  pageSize?: number;
  retryWaitMs?: number;
};

type EiaRow = { period?: unknown; value?: unknown };
type EiaBody = { response?: { total?: unknown; data?: unknown }; error?: unknown };

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

function startFor(now: Date, opts: EiaCollectorOptions): string {
  if (opts.startDate) return opts.startDate;
  const d = new Date(now.getTime() - (opts.lookbackDays ?? 14) * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function buildUrl(cfg: EiaSeriesConfig, apiKey: string, start: string, offset: number, length: number): string {
  const q = [
    `api_key=${encodeURIComponent(apiKey)}`,
    `frequency=${cfg.frequency}`,
    `data[0]=value`,
    `facets[series][]=${encodeURIComponent(cfg.series)}`,
    `start=${start}`,
    `sort[0][column]=period`,
    `sort[0][direction]=desc`,
    `offset=${offset}`,
    `length=${length}`,
  ].join("&");
  return `https://api.eia.gov/v2/${cfg.route}/data/?${q}`;
}

function parseBody(text: string): { rows: EiaRow[]; total: number } {
  let body: EiaBody;
  try {
    body = JSON.parse(text) as EiaBody;
  } catch {
    throw new SourceUnavailable("EIA returned a page that is not JSON");
  }
  if (body.error !== undefined) throw new SourceUnavailable("EIA returned an error response");
  const data = body.response?.data;
  if (!Array.isArray(data)) throw new SourceUnavailable("EIA response has no data");
  const total = Number(body.response?.total);
  return { rows: data as EiaRow[], total: Number.isFinite(total) ? total : data.length };
}

export function createEiaCollector(opts: EiaCollectorOptions): Collector {
  const pageSize = opts.pageSize ?? 5000;

  return {
    code: "eia",
    async collect(now: Date): Promise<ObservationInput[]> {
      const out: ObservationInput[] = [];
      const collectedAt = now.toISOString();
      const start = startFor(now, opts);

      for (const [seriesCode, cfg] of Object.entries(opts.seriesMap)) {
        let offset = 0;
        for (;;) {
          const url = buildUrl(cfg, opts.apiKey, start, offset, pageSize);
          const text = await httpGet(url, { fetchImpl: opts.fetchImpl, waitMs: opts.retryWaitMs });
          const { rows, total } = parseBody(text);

          for (const row of rows) {
            const period = typeof row.period === "string" ? row.period : "";
            if (!DAY_FORMAT.test(period)) continue;
            if (row.value === null || row.value === undefined || row.value === "") continue;
            const value = Number(row.value);
            if (!Number.isFinite(value)) continue;
            out.push({ seriesCode, obsDate: period, value, sourceCode: "eia", collectedAt });
          }

          offset += pageSize;
          if (rows.length === 0 || offset >= total) break;
        }
      }
      return out;
    },
  };
}
