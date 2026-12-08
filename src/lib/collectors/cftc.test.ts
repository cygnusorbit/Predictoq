import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createCftcCollector } from "@/lib/collectors/cftc";
import { SourceUnavailable } from "@/lib/http";
import { CFTC_SERIES, CFTC_SOURCE, SERIES_LABELS } from "@/lib/seriesConfig";
import { assertSafePageUrl } from "@/lib/store";

const fixture = readFileSync("src/lib/collectors/fixtures/cftc-real.json", "utf8");
const respond = (body: string, status = 200) => async () => new Response(body, { status });
const NOW = new Date("2026-12-08T10:00:00Z");
const make = (fetchImpl: unknown) =>
  createCftcCollector({ seriesMap: CFTC_SERIES, fetchImpl: fetchImpl as typeof fetch, retryWaitMs: 0 });

describe("CFTC collector (real saved rows, captured 2026-12-08)", () => {
  it("turns 24 real rows into 6 series x 8 weeks", async () => {
    const rows = await make(respond(fixture)).collect(NOW);
    expect(rows).toHaveLength(48);
    for (const code of Object.keys(CFTC_SERIES)) expect(rows.filter((r) => r.seriesCode === code)).toHaveLength(8);
  });

  it("WTI 2026-12-01: open interest and net position (long minus short) match the official report", async () => {
    const rows = await make(respond(fixture)).collect(NOW);
    const get = (code: string) => rows.find((r) => r.seriesCode === code && r.obsDate === "2026-12-01");
    expect(get("CFTC_WTI_OPEN_INTEREST")?.value).toBe(1850112);
    expect(get("CFTC_WTI_NONCOMM_NET")?.value).toBe(287747 - 246157);
    expect(get("CFTC_WTI_NONCOMM_NET")).toMatchObject({ sourceCode: "cftc", collectedAt: "2026-12-08T10:00:00.000Z" });
  });

  it("every report date is a Tuesday", async () => {
    const rows = await make(respond(fixture)).collect(NOW);
    for (const r of rows) expect(new Date(`${r.obsDate}T00:00:00Z`).getUTCDay(), r.obsDate).toBe(2);
  });

  it("ignores rows from other markets, duplicates, and rows with missing numbers", async () => {
    const body = JSON.stringify([
      { cftc_contract_market_code: "999999", report_date_as_yyyy_mm_dd: "2026-12-01T00:00:00.000", open_interest_all: "5" },
      { cftc_contract_market_code: "067651", report_date_as_yyyy_mm_dd: "2026-12-01T00:00:00.000", open_interest_all: "10", noncomm_positions_long_all: "7", noncomm_positions_short_all: "3" },
      { cftc_contract_market_code: "067651", report_date_as_yyyy_mm_dd: "2026-12-01T00:00:00.000", open_interest_all: "99", noncomm_positions_long_all: "1", noncomm_positions_short_all: "1" },
      { cftc_contract_market_code: "067651", report_date_as_yyyy_mm_dd: "2026-11-24T00:00:00.000", open_interest_all: "", noncomm_positions_long_all: "x" },
    ]);
    const rows = await make(respond(body)).collect(NOW);
    expect(rows.map((r) => [r.seriesCode, r.obsDate, r.value])).toEqual([
      ["CFTC_WTI_NONCOMM_NET", "2026-12-01", 4],
      ["CFTC_WTI_OPEN_INTEREST", "2026-12-01", 10],
    ]);
  });

  it("asks once for all three markets, 60 days back", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response("[]"));
    await make(fetchImpl).collect(NOW);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const url = decodeURIComponent(String(fetchImpl.mock.calls[0]?.[0] ?? ""));
    expect(url).toContain("'067651','023651','002602'");
    expect(url).toContain("2026-10-09T00:00:00.000");
  });

  it("reads every page when the history is longer than one page of 5000 rows", async () => {
    const full = Array.from({ length: 5000 }, (_, i) => ({
      cftc_contract_market_code: "067651",
      report_date_as_yyyy_mm_dd: new Date(Date.UTC(1900, 0, 2 + 7 * i)).toISOString(),
      open_interest_all: String(i), noncomm_positions_long_all: "2", noncomm_positions_short_all: "1",
    }));
    const last = [{ cftc_contract_market_code: "067651", report_date_as_yyyy_mm_dd: "2026-12-01T00:00:00.000", open_interest_all: "7", noncomm_positions_long_all: "5", noncomm_positions_short_all: "2" }];
    const fetchImpl = vi.fn(async (url: string) => new Response(JSON.stringify(decodeURIComponent(url).includes("$offset=5000") ? last : full)));
    const rows = await make(fetchImpl).collect(NOW);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(rows.filter((r) => r.seriesCode === "CFTC_WTI_OPEN_INTEREST")).toHaveLength(5001);
    expect(rows.find((r) => r.obsDate === "2026-12-01" && r.seriesCode === "CFTC_WTI_OPEN_INTEREST")?.value).toBe(7);
  });

  it("fails clearly on errors or junk", async () => {
    await expect(make(respond("nope", 500)).collect(NOW)).rejects.toBeInstanceOf(SourceUnavailable);
    await expect(make(respond("<html>")).collect(NOW)).rejects.toThrow(/not JSON/);
    await expect(make(respond(JSON.stringify({ error: true }))).collect(NOW)).rejects.toThrow(/not a list/);
  });

  it("has a safe public source link and a label for every series", () => {
    expect(() => assertSafePageUrl(CFTC_SOURCE.pageUrl)).not.toThrow();
    for (const code of Object.keys(CFTC_SERIES)) expect(SERIES_LABELS[code]?.sourceCode).toBe("cftc");
  });
});
