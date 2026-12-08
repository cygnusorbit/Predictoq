import { describe, it, expect } from "vitest";
import { buildReport } from "@/scanner/report";
import { DEFAULT_CONFIG } from "@/scanner/config";
import type { ClaimRecord, WalkForwardResult } from "@/scanner/walkforward";

const cfg = DEFAULT_CONFIG;

function record(i: number, hit: boolean): ClaimRecord {
  return {
    market: "WTI",
    date: `2025-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
    claim: { dir: "long", targetPct: 3, holdDays: 9, hits: 44, cases: 48, accuracy: 0.92, lowerBound: 0.8, baseRate: 0.5 },
    actualHit: hit,
    signal: true,
    nearMiss: false,
  };
}

function result(hits: number, total: number, extra: Partial<WalkForwardResult> = {}): WalkForwardResult {
  return {
    market: "WTI",
    windowYears: 15,
    tested: 1000,
    skipped: 900,
    shortHistory: false,
    records: Array.from({ length: total }, (_, i) => record(i, i < hits)),
    ...extra,
  };
}

const lowSeasonal = { "WTI|15": { accuracy: 0.6, cases: 400 } };

describe("buildReport", () => {
  it("the same input gives the same report", () => {
    const a = buildReport([result(37, 40)], lowSeasonal, cfg, "2026-12-08");
    const b = buildReport([result(37, 40)], lowSeasonal, cfg, "2026-12-08");
    expect(a).toEqual(b);
  });
  it("has a table row per market and window with the key figures", () => {
    const r = buildReport([result(37, 40), result(30, 40, { windowYears: 10 })], lowSeasonal, cfg, "2026-12-08");
    expect(r.markdown).toContain("| WTI | 15 years |");
    expect(r.markdown).toContain("| WTI | 10 years |");
    expect(r.markdown).toContain("92.5%");
    expect(r.csv.split("\n")[0]).toContain("market,window,date");
  });
  it("verdict is pass when actual is within 5 points of claimed, beats the base rate and the seasonal benchmark", () => {
    expect(buildReport([result(37, 40)], lowSeasonal, cfg, "2026-12-08").verdict).toBe("pass");
  });
  it("verdict is not pass when the seasonal benchmark does as well", () => {
    const r = buildReport([result(37, 40)], { "WTI|15": { accuracy: 0.95, cases: 400 } }, cfg, "2026-12-08");
    expect(r.verdict).not.toBe("pass");
  });
  it("verdict is weak at 70 to 85 percent and fail when nothing beats chance", () => {
    expect(buildReport([result(32, 40)], lowSeasonal, cfg, "2026-12-08").verdict).toBe("weak");
    expect(buildReport([result(18, 40)], lowSeasonal, cfg, "2026-12-08").verdict).toBe("fail");
  });
  it("short history markets are labeled and cannot pass", () => {
    const r = buildReport([result(40, 40, { shortHistory: true, records: [] })], {}, cfg, "2026-12-08");
    expect(r.markdown).toContain("short history");
    expect(r.verdict).toBe("fail");
  });
  it("the Telegram text is short and carries the disclaimer", () => {
    const r = buildReport([result(37, 40)], lowSeasonal, cfg, "2026-12-08");
    expect(r.telegram.length).toBeLessThan(600);
    expect(r.telegram).toContain("Forecast, not financial advice");
    expect(r.telegram).toContain("PASS");
  });
});
