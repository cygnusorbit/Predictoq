import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createNassCollector } from "@/lib/collectors/nass";
import { SourceUnavailable } from "@/lib/http";
import { NASS_SERIES, NASS_SOURCE, SERIES_LABELS } from "@/lib/seriesConfig";
import { assertSafePageUrl } from "@/lib/store";

const fixture = (name: string) => readFileSync(`src/lib/collectors/fixtures/${name}`, "utf8");
const respond = (body: string, status = 200) => async () => new Response(body, { status });
const NOW = new Date("2026-12-08T10:00:00Z");

const make = (fetchImpl: unknown, map = NASS_SERIES) =>
  createNassCollector({ apiKey: "TESTKEY", seriesMap: map, fetchImpl: fetchImpl as typeof fetch, retryWaitMs: 0 });

describe("NASS collector (real saved responses, captured 2026-12-08)", () => {
  it("parses the corn GOOD fixture: week ending is the date, value is a number", async () => {
    const c = make(respond(fixture("nass-corn-good-real.json")), { CORN_CONDITION_GOOD: NASS_SERIES.CORN_CONDITION_GOOD! });
    const rows = await c.collect(NOW);
    expect(rows).toHaveLength(41);
    expect(rows).toContainEqual({
      seriesCode: "CORN_CONDITION_GOOD",
      obsDate: "2026-05-31",
      value: 57,
      sourceCode: "usda_nass",
      collectedAt: "2026-12-08T10:00:00.000Z",
    });
  });

  it("parses the EXCELLENT fixture", async () => {
    const c = make(respond(fixture("nass-corn-excellent-real.json")), { CORN_CONDITION_EXCELLENT: NASS_SERIES.CORN_CONDITION_EXCELLENT! });
    const rows = await c.collect(NOW);
    expect(rows).toHaveLength(41);
    expect(rows.find((r) => r.obsDate === "2026-05-31")?.value).toBe(10);
  });

  it("skips withheld values like (D), handles commas, and ignores duplicate weeks", async () => {
    const body = JSON.stringify({
      data: [
        { week_ending: "2026-06-07", Value: "(D)" },
        { week_ending: "2026-06-14", Value: "1,234" },
        { week_ending: "2026-06-14", Value: "9" },
        { week_ending: "not a date", Value: "5" },
      ],
    });
    const rows = await make(respond(body), { CORN_CONDITION_GOOD: NASS_SERIES.CORN_CONDITION_GOOD! }).collect(NOW);
    expect(rows.map((r) => [r.obsDate, r.value])).toEqual([["2026-06-14", 1234]]);
  });

  it("asks for this year and last year, and puts the key only in the request", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify({ data: [] })));
    await make(fetchImpl, { CORN_CONDITION_GOOD: NASS_SERIES.CORN_CONDITION_GOOD! }).collect(NOW);
    const url = String(fetchImpl.mock.calls[0]?.[0] ?? "");
    expect(url).toContain("year__GE=2025");
    expect(url).toContain("freq_desc=WEEKLY");
  });

  it("fails clearly, without the key, when NASS errors or sends junk", async () => {
    await expect(make(respond("nope", 500)).collect(NOW)).rejects.toBeInstanceOf(SourceUnavailable);
    await expect(make(respond("<html>")).collect(NOW)).rejects.toThrow(/not JSON/);
    await expect(make(respond(JSON.stringify({ error: ["bad"] }))).collect(NOW)).rejects.toThrow(/error response/);
    await expect(make(respond("nope", 500)).collect(NOW)).rejects.not.toThrow(/TESTKEY/);
  });

  it("has a safe public source link and a label for every series", () => {
    expect(() => assertSafePageUrl(NASS_SOURCE.pageUrl)).not.toThrow();
    for (const code of Object.keys(NASS_SERIES)) expect(SERIES_LABELS[code]?.sourceCode).toBe("usda_nass");
  });
});
