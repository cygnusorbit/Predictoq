import { describe, expect, it } from "vitest";
import { visibleTo } from "@/lib/site/showTo";

describe("show to", () => {
  it("shows each rule to the right people", () => {
    const table = { all: [true, true, true], visitors: [true, false, false], members: [false, true, true], team: [false, false, true] } as const;
    for (const [rule, [v, m, t]] of Object.entries(table)) {
      expect([visibleTo(rule, "visitor"), visibleTo(rule, "member"), visibleTo(rule, "team")]).toEqual([v, m, t]);
    }
  });
  it("treats a missing or unknown rule as everyone", () => {
    expect(visibleTo(undefined, "visitor")).toBe(true);
    expect(visibleTo("nobody", "visitor")).toBe(true);
  });
});
