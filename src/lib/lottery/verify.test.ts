import { describe, expect, it } from "vitest";
import { handCheckSample, passes, verifyGame, type VDraw } from "@/lib/lottery/verify";

const toto = (key: string, date: string, nums = ["01", "02", "03", "04", "05", "06"], add = "07"): VDraw => ({
  drawKey: key, drawDate: date,
  results: [...nums.map((v, i) => ({ tier: "main", position: i + 1, value: v })), { tier: "additional", position: 1, value: add }],
});

describe("lottery verification", () => {
  it("passes clean TOTO draws", () => {
    const v = verifyGame("sg_toto", [toto("100", "2026-12-01"), toto("101", "2026-12-04"), toto("102", "2026-12-07")]);
    expect(passes(v)).toBe(true);
    expect(v.gaps).toEqual([]);
    expect(v.source).toContain("Single official source");
  });
  it("finds a missing draw number", () => {
    const v = verifyGame("sg_toto", [toto("100", "2026-12-01"), toto("102", "2026-12-07")]);
    expect(v.missingKeys).toEqual(["101"]);
    expect(passes(v)).toBe(false);
  });
  it("finds a repeated TOTO number and a wrong count", () => {
    expect(passes(verifyGame("sg_toto", [toto("1", "2026-12-01", ["01", "01", "03", "04", "05", "06"])]))).toBe(false);
    expect(passes(verifyGame("sg_toto", [toto("1", "2026-12-01", ["01", "02", "03"])]))).toBe(false);
  });
  it("lists an unusual gap without failing the game", () => {
    const v = verifyGame("sg_toto", [toto("1", "2026-01-01"), toto("2", "2026-03-01")]);
    expect(v.gaps).toEqual([{ from: "2026-01-01", to: "2026-03-01", days: 59 }]);
    expect(passes(v)).toBe(true);
  });
  it("expects Thai draws about 14 to 17 days apart", () => {
    const thai = (d: string): VDraw => ({ drawKey: d, drawDate: d, results: [{ tier: "first", position: 1, value: "123456" }] });
    const v = verifyGame("th_glo", [thai("2026-11-16"), thai("2026-12-01"), thai("2026-12-16")]);
    expect(v.gaps).toEqual([]);
    expect(verifyGame("th_glo", [thai("2026-11-01"), thai("2026-12-01")]).gaps).toHaveLength(1);
  });
  it("accepts the older Thai prize structure before September 2015", () => {
    const part = (tier: string, n: number, digits: number) => Array.from({ length: n }, (_, i) => ({ tier, position: i + 1, value: String(i).padStart(digits, "0") }));
    const draw = (date: string): VDraw => ({
      drawKey: date, drawDate: date,
      results: [...part("first", 1, 6), ...part("second", 5, 6), ...part("third", 10, 6), ...part("fourth", 50, 6), ...part("fifth", 100, 6), ...part("last2", 1, 2), ...part("near1", 2, 6), ...part("last3b", 4, 3)],
    });
    expect(passes(verifyGame("th_glo", [draw("2012-05-02")]))).toBe(true);
    expect(passes(verifyGame("th_glo", [draw("2016-05-02")]))).toBe(false);
  });
  it("picks the same hand-check draws every time", () => {
    const list = Array.from({ length: 100 }, (_, i) => ({ drawKey: String(i), drawDate: `2026-01-${String((i % 28) + 1).padStart(2, "0")}` }));
    const a = handCheckSample(list);
    expect(a).toEqual(handCheckSample(list));
    expect(a.map((d) => d.drawKey)).toContain("0");
    expect(a.map((d) => d.drawKey)).toContain("99");
    expect(a).toHaveLength(8);
  });
});
