import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createMarsCollector } from "@/lib/collectors/mars";
import { SourceUnavailable } from "@/lib/http";
import { MARS_SERIES, MARS_SOURCE, SERIES_LABELS } from "@/lib/seriesConfig";
import { assertSafePageUrl } from "@/lib/store";

const fixture = readFileSync("src/lib/collectors/fixtures/mars-illinois-corn-real.json", "utf8");
const respond = (body: string, status = 200) => async () => new Response(body, { status });
const NOW = new Date("2026-12-08T10:00:00Z");
const make = (fetchImpl: unknown, extra = {}) =>
  createMarsCollector({ apiKey: "TESTKEY", seriesMap: MARS_SERIES, fetchImpl: fetchImpl as typeof fetch, retryWaitMs: 0, ...extra });

describe("MARS collector (real saved rows, captured 2026-12-08)", () => {
  it("picks only the Chicago mills current-delivery rows: one price per day", async () => {
    const rows = await make(respond(fixture)).collect(NOW);
    expect(rows).toHaveLength(13);
    expect(new Set(rows.map((r) => r.obsDate)).size).toBe(13);
  });

  it("latest day 2026-12-07 is 4.7075 USD per bushel", async () => {
    const rows = await make(respond(fixture)).collect(NOW);
    expect(rows).toContainEqual({
      seriesCode: "ILLINOIS_CORN_CASH_CHICAGO",
      obsDate: "2026-12-07",
      value: 4.7075,
      sourceCode: "usda_ams",
      collectedAt: "2026-12-08T10:00:00.000Z",
    });
  });

  it("sends the key as the basic-auth username, over HTTPS, in one 180-day window for 14 days", async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => new Response(fixture));
    await make(fetchImpl).collect(NOW);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toMatch(/^https:\/\/marsapi\.ams\.usda\.gov\/services\/v1\.2\/reports\/3192\?q=report_begin_date=11\/24\/2026:12\/08\/2026/);
    expect(String(url)).not.toContain("TESTKEY");
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("TESTKEY:").toString("base64")}`);
  });

  it("splits a long history into 180-day windows", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(fixture));
    await make(fetchImpl, { lookbackDays: 400 }).collect(NOW);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("ignores rows with a missing price, other commodities and duplicates", async () => {
    const row = (extra: Record<string, unknown>) => ({
      commodity: "Corn", trade_loc: "Chicago", delivery_point: "Mills and Processors", current: "Yes", class: "Yellow", grade: "US #2",
      report_date: "12/01/2026", avg_price: 4.5, ...extra,
    });
    const body = JSON.stringify([{ reportSection: "Report Detail", results: [
      row({}), row({ avg_price: 9 }), row({ report_date: "12/02/2026", avg_price: null }), row({ commodity: "Soybeans", report_date: "12/03/2026" }),
    ] }]);
    const rows = await make(respond(body)).collect(NOW);
    expect(rows.map((r) => [r.obsDate, r.value])).toEqual([["2026-12-01", 4.5]]);
  });

  it("returns nothing, without error, when a window has no detail section", async () => {
    expect(await make(respond(JSON.stringify([{ reportSection: "Report Header", results: [] }]))).collect(NOW)).toEqual([]);
  });

  it("fails clearly, without the key, on errors or junk", async () => {
    await expect(make(respond("nope", 401)).collect(NOW)).rejects.toBeInstanceOf(SourceUnavailable);
    await expect(make(respond("<html>")).collect(NOW)).rejects.toThrow(/not JSON/);
    await expect(make(respond(JSON.stringify({ error: 1 }))).collect(NOW)).rejects.toThrow(/not a list/);
    await expect(make(respond("nope", 401)).collect(NOW)).rejects.not.toThrow(/TESTKEY/);
  });

  it("has a safe public source link and a label for the series", () => {
    expect(() => assertSafePageUrl(MARS_SOURCE.pageUrl)).not.toThrow();
    for (const code of Object.keys(MARS_SERIES)) expect(SERIES_LABELS[code]?.sourceCode).toBe("usda_ams");
  });
});
