import { httpGet, SourceUnavailable } from "@/lib/http";
import type { ObservationInput } from "@/lib/store";
import type { CftcSeriesConfig } from "@/lib/seriesConfig";
import type { Collector } from "@/lib/collectors/types";

export type CftcCollectorOptions = {
  seriesMap: Record<string, CftcSeriesConfig>;
  fetchImpl?: typeof fetch;
  /** Days to look back from `now`. Covers late corrections. Default 60. */
  lookbackDays?: number;
  retryWaitMs?: number;
};

type CftcRow = Record<string, unknown>;

/** Legacy Commitments of Traders, futures only, on the CFTC Public Reporting Environment (no key needed). */
const ENDPOINT = "https://publicreporting.cftc.gov/resource/6dca-aqww.json";

const PAGE_SIZE = 5000;

function buildUrl(marketCodes: string[], start: string, offset: number): string {
  const codes = marketCodes.map((c) => `'${c}'`).join(",");
  const q = new URLSearchParams({
    $where: `cftc_contract_market_code in(${codes}) AND report_date_as_yyyy_mm_dd >= '${start}T00:00:00.000'`,
    $order: "report_date_as_yyyy_mm_dd",
    $limit: String(PAGE_SIZE),
    $offset: String(offset),
  });
  return `${ENDPOINT}?${q.toString()}`;
}

function parseBody(text: string): CftcRow[] {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new SourceUnavailable("CFTC returned a page that is not JSON");
  }
  if (!Array.isArray(body)) throw new SourceUnavailable("CFTC response is not a list of rows");
  return body as CftcRow[];
}

function num(raw: unknown): number | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const n = Number(raw);
  return raw !== "" && Number.isFinite(n) ? n : null;
}

function metricOf(row: CftcRow, metric: CftcSeriesConfig["metric"]): number | null {
  if (metric === "open_interest") return num(row.open_interest_all);
  const long = num(row.noncomm_positions_long_all);
  const short = num(row.noncomm_positions_short_all);
  return long === null || short === null ? null : long - short;
}

export function createCftcCollector(opts: CftcCollectorOptions): Collector {
  return {
    code: "cftc",
    async collect(now: Date): Promise<ObservationInput[]> {
      const start = new Date(now.getTime() - (opts.lookbackDays ?? 60) * 86_400_000).toISOString().slice(0, 10);
      const marketCodes = [...new Set(Object.values(opts.seriesMap).map((c) => c.marketCode))];
      // Oldest first, in pages, so a long history is never cut off at the newest end.
      const rows: CftcRow[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const text = await httpGet(buildUrl(marketCodes, start, offset), { fetchImpl: opts.fetchImpl, waitMs: opts.retryWaitMs });
        const page = parseBody(text);
        rows.push(...page);
        if (page.length < PAGE_SIZE) break;
      }

      const out: ObservationInput[] = [];
      const collectedAt = now.toISOString();
      for (const [seriesCode, cfg] of Object.entries(opts.seriesMap)) {
        const seen = new Set<string>();
        for (const row of rows) {
          if (row.cftc_contract_market_code !== cfg.marketCode) continue;
          const day = typeof row.report_date_as_yyyy_mm_dd === "string" ? row.report_date_as_yyyy_mm_dd.slice(0, 10) : "";
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || seen.has(day)) continue;
          const value = metricOf(row, cfg.metric);
          if (value === null) continue;
          seen.add(day);
          out.push({ seriesCode, obsDate: day, value, sourceCode: "cftc", collectedAt });
        }
      }
      return out;
    },
  };
}
