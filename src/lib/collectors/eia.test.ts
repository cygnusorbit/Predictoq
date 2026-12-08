import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createEiaCollector } from "@/lib/collectors/eia";
import { SourceUnavailable } from "@/lib/http";
import { EIA_SERIES, EIA_SOURCE } from "@/lib/seriesConfig";
import { assertSafePageUrl } from "@/lib/store";
import { isExpectedDay } from "@/lib/tradingCalendar";

const fixture = (name: string) => readFileSync(`src/lib/collectors/fixtures/${name}`, "utf8");
const respond = (body: string, status = 200) => async () => new Response(body, { status });
const NOW = new Date("2026-12-08T10:00:00Z");

const make = (fetchImpl: typeof fetch, extra = {}) =>
  createEiaCollector({
    apiKey: "TESTKEY",
    seriesMap: { WTI_SPOT: EIA_SERIES.WTI_SPOT!, HENRY_HUB_SPOT: EIA_SERIES.HENRY_HUB_SPOT! },
    fetchImpl,
    retryWaitMs: 0,
    ...extra,
  });

describe("EIA collector", () => {
  it("parses the WTI fixture", async () => {
    const only = createEiaCollector({
      apiKey: "TESTKEY",
      seriesMap: { WTI_SPOT: EIA_SERIES.WTI_SPOT! },
      fetchImpl: respond(fixture("eia-wti.json")) as unknown as typeof fetch,
      retryWaitMs: 0,
    });
    const rows = await only.collect(NOW);
    const first = JSON.parse(fixture("eia-wti.json")).response.data[0];
    expect(rows[0]).toEqual({
      seriesCode: "WTI_SPOT",
      obsDate: first.period,
      value: Number(first.value),
      sourceCode: "eia",
      collectedAt: "2026-12-08T10:00:00.000Z",
    });
  });

  it("skips rows with a null value", async () => {
    const only = createEiaCollector({
      apiKey: "TESTKEY",
      seriesMap: { WTI_SPOT: EIA_SERIES.WTI_SPOT! },
      fetchImpl: respond(fixture("eia-wti.json")) as unknown as typeof fetch,
      retryWaitMs: 0,
    });
    const rows = await only.collect(NOW);
    expect(rows.map((r) => r.obsDate)).toEqual(["2026-12-04", "2026-12-03", "2026-12-01"]);
  });

  it("collects every configured series", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      new Response(String(url).includes("natural-gas") ? fixture("eia-henry-hub.json") : fixture("eia-wti.json")),
    );
    const rows = await make(fetchImpl as unknown as typeof fetch).collect(NOW);
    expect(new Set(rows.map((r) => r.seriesCode))).toEqual(new Set(["WTI_SPOT", "HENRY_HUB_SPOT"]));
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("asks for the series, the route and a start date, with the key in the address", async () => {
    const fetchImpl = vi.fn(async () => new Response(fixture("eia-henry-hub.json")));
    const only = createEiaCollector({
      apiKey: "TESTKEY",
      seriesMap: { HENRY_HUB_SPOT: EIA_SERIES.HENRY_HUB_SPOT! },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      lookbackDays: 10,
      retryWaitMs: 0,
    });
    await only.collect(NOW);
    const url = decodeURIComponent(String((fetchImpl.mock.calls[0] as unknown[])[0]));
    expect(url).toContain("https://api.eia.gov/v2/natural-gas/pri/fut/data/");
    expect(url).toContain("facets[series][]=RNGWHHD");
    expect(url).toContain("frequency=daily");
    expect(url).toContain("start=2026-11-28");
    expect(url).toContain("api_key=TESTKEY");
  });

  it("pages through results when the total is larger than one page", async () => {
    const page = (period: string, total: string) =>
      JSON.stringify({ response: { total, data: [{ period, series: "RWTC", value: "1.5" }] } });
    const fetchImpl = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(new Response(page("2026-12-02", "2")))
      .mockResolvedValueOnce(new Response(page("2026-12-01", "2")));
    const only = createEiaCollector({
      apiKey: "K",
      seriesMap: { WTI_SPOT: EIA_SERIES.WTI_SPOT! },
      fetchImpl: fetchImpl as unknown as typeof fetch,
      pageSize: 1,
      retryWaitMs: 0,
    });
    const rows = await only.collect(NOW);
    expect(rows).toHaveLength(2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("bad JSON throws SourceUnavailable", async () => {
    await expect(make(respond("<html>maintenance</html>") as unknown as typeof fetch).collect(NOW)).rejects.toThrow(
      SourceUnavailable,
    );
  });

  it("an EIA error body throws SourceUnavailable without the key in the message", async () => {
    const body = JSON.stringify({ error: "API_KEY_MISSING", code: 403 });
    const err = await make(respond(body) as unknown as typeof fetch).collect(NOW).catch((e) => e);
    expect(err).toBeInstanceOf(SourceUnavailable);
    expect(String(err.message)).not.toContain("TESTKEY");
  });

  it("a response with no data array throws SourceUnavailable", async () => {
    const body = JSON.stringify({ response: { total: "0" } });
    await expect(make(respond(body) as unknown as typeof fetch).collect(NOW)).rejects.toThrow(SourceUnavailable);
  });

  it("ignores rows whose period is not a daily date", async () => {
    const body = JSON.stringify({ response: { total: "2", data: [
      { period: "2026-12", series: "RWTC", value: "1" },
      { period: "2026-12-01", series: "RWTC", value: "2" },
    ] } });
    const only = createEiaCollector({
      apiKey: "K",
      seriesMap: { WTI_SPOT: EIA_SERIES.WTI_SPOT! },
      fetchImpl: respond(body) as unknown as typeof fetch,
      retryWaitMs: 0,
    });
    expect((await only.collect(NOW)).map((r) => r.obsDate)).toEqual(["2026-12-01"]);
  });
});

describe("EIA source seed", () => {
  it("has an https page link with no api key", () => {
    expect(() => assertSafePageUrl(EIA_SOURCE.pageUrl)).not.toThrow();
    expect(EIA_SOURCE.pageUrl.startsWith("https://")).toBe(true);
    expect(EIA_SOURCE.pageUrl.toLowerCase()).not.toContain("key");
  });
});

describe("EIA collector with real saved responses (captured 2026-12-08)", () => {
  const cases = [
    ["WTI_SPOT", "eia-wti-real.json"],
    ["HENRY_HUB_SPOT", "eia-henry-hub-real.json"],
  ] as const;

  for (const [code, file] of cases) {
    it(`${code}: parses every row, and every weekday without data is a listed holiday`, async () => {
      const c = createEiaCollector({
        apiKey: "TESTKEY",
        seriesMap: { [code]: EIA_SERIES[code]! },
        fetchImpl: respond(fixture(file)) as unknown as typeof fetch,
        retryWaitMs: 0,
      });
      const rows = await c.collect(NOW);
      expect(rows).toHaveLength(37);
      expect(rows[0]).toMatchObject({ seriesCode: code, obsDate: "2026-12-01" });
      const have = new Set(rows.map((r) => r.obsDate));
      for (let t = Date.UTC(2026, 9, 9); t <= Date.UTC(2026, 11, 1); t += 86_400_000) {
        const day = new Date(t).toISOString().slice(0, 10);
        if (isExpectedDay(code, day)) expect(have.has(day), day).toBe(true);
      }
    });
  }
});

describe("EIA weekly series with real saved responses (captured 2026-12-08)", () => {
  const cases = [
    ["CRUDE_STOCKS_US", "eia-crude-stocks-real.json", 422194],
    ["NATGAS_STORAGE_L48", "eia-gas-storage-real.json", 3834],
  ] as const;

  for (const [code, file, latest] of cases) {
    it(`${code}: 16 weeks, latest week ending 2026-11-27, every week ends on a Friday`, async () => {
      const c = createEiaCollector({
        apiKey: "TESTKEY",
        seriesMap: { [code]: EIA_SERIES[code]! },
        fetchImpl: respond(fixture(file)) as unknown as typeof fetch,
        retryWaitMs: 0,
      });
      const rows = await c.collect(NOW);
      expect(rows).toHaveLength(16);
      expect(rows[0]).toMatchObject({ seriesCode: code, obsDate: "2026-11-27", value: latest, sourceCode: "eia" });
      for (const r of rows) expect(new Date(`${r.obsDate}T00:00:00Z`).getUTCDay(), r.obsDate).toBe(5);
    });
  }

  it("weekly series are labelled for the Data Library and left out of the daily gap checks", async () => {
    const { EIA_DAILY_SERIES, SERIES_LABELS } = await import("@/lib/seriesConfig");
    expect(EIA_DAILY_SERIES).toEqual(["WTI_SPOT", "HENRY_HUB_SPOT"]);
    for (const code of ["CRUDE_STOCKS_US", "NATGAS_STORAGE_L48"]) expect(SERIES_LABELS[code]?.sourceCode).toBe("eia");
  });
});
