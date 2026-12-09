import { describe, expect, it } from "vitest";
import { assessGame, formatFreshnessNote, missingKeys } from "@/lib/lottery/freshness";

const NOW = new Date("2026-12-09T10:00:00Z");

describe("lottery freshness", () => {
  it("finds missing Singapore draw numbers", () => {
    const rows = ["3930", "3928", "3927"].map((k) => ({ drawKey: k, drawDate: "2026-12-07" }));
    expect(missingKeys("sg_toto", rows)).toEqual(["3929"]);
  });
  it("never checks Thai keys", () => {
    expect(missingKeys("th_glo", [{ drawKey: "2026-12-01", drawDate: "2026-12-01" }])).toEqual([]);
  });
  it("flags a quiet game as overdue", () => {
    expect(assessGame("sg_4d", [{ drawKey: "5000", drawDate: "2026-12-06" }], NOW).overdue).toBe(false);
    expect(assessGame("sg_4d", [{ drawKey: "5000", drawDate: "2026-12-01" }], NOW).overdue).toBe(true);
    expect(assessGame("th_glo", [{ drawKey: "2026-12-01", drawDate: "2026-12-01" }], NOW).overdue).toBe(false);
  });
  it("treats an empty game as overdue", () => {
    const f = assessGame("sg_toto", [], NOW);
    expect(f.overdue).toBe(true);
    expect(formatFreshnessNote([f])).toContain("no draws stored");
  });
  it("writes one readable line", () => {
    const note = formatFreshnessNote([assessGame("sg_toto", [{ drawKey: "3930", drawDate: "2026-12-07" }, { drawKey: "3928", drawDate: "2026-12-04" }], NOW)]);
    expect(note).toBe("Lottery data: TOTO 2026-12-07 (ok; missing draw 3929).");
  });
});
