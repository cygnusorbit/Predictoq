import { describe, expect, it } from "vitest";
import { rangeTest } from "@/scanner/range";
import { buildRangeReport, overallVerdict } from "@/scanner/rangeReport";
import type { Point } from "@/scanner/types";

function prices(days: number, volOf: (i: number) => number): Point[] {
  let s = 3;
  const u = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  const out: Point[] = [];
  const d = new Date(Date.UTC(2004, 0, 1));
  let p = 40;
  while (out.length < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    p *= Math.exp(volOf(out.length) * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()));
    out.push({ date: d.toISOString().slice(0, 10), value: p });
  }
  return out;
}

describe("Gate C report", () => {
  const clustered = rangeTest("WTI", prices(16 * 261, (i) => (Math.floor(i / 120) % 3 === 0 ? 0.035 : 0.012)));
  const short = rangeTest("CORN", prices(6 * 261, () => 0.01));

  it("passes the gate when one market passes, and says so in every output", () => {
    expect(overallVerdict([clustered, short])).toBe("pass");
    const r = buildRangeReport([clustered, short], "2026-12-11");
    expect(r.markdown).toContain("**Gate C: PASS");
    expect(r.markdown).toContain("## CORN: SHORT HISTORY (not counted)");
    expect(r.markdown).toContain("not financial advice");
    expect(r.telegram.split("\n")[0]).toBe("Predictoq Gate C (range forecasts) 2026-12-11: PASS");
    expect(r.telegram).toContain("CORN: short history, not counted");
  }, 120_000);

  it("fails the gate when no market passes", () => {
    expect(overallVerdict([short])).toBe("fail");
    expect(buildRangeReport([short], "2026-12-11").markdown).toContain("**Gate C: FAIL");
  });

  it("writes one CSV row per forecast day and method", () => {
    const csv = buildRangeReport([clustered], "2026-12-11").csv.trim().split("\n");
    expect(csv[0]).toBe("market,horizon,method,date,ewma_vol,outcome,lo50,hi50,lo80,hi80,in50,in80");
    expect(csv.length - 1).toBe(clustered.records.length);
  }, 120_000);
});
