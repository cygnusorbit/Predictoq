import { describe, expect, it } from "vitest";
import { totoGroup } from "@/lib/lottery/view";

describe("totoGroup", () => {
  it("maps matches and the additional number to prize groups 1 to 7", () => {
    expect(totoGroup(6, false)).toBe(1);
    expect(totoGroup(5, true)).toBe(2);
    expect(totoGroup(5, false)).toBe(3);
    expect(totoGroup(4, true)).toBe(4);
    expect(totoGroup(4, false)).toBe(5);
    expect(totoGroup(3, true)).toBe(6);
    expect(totoGroup(3, false)).toBe(7);
  });
  it("pays nothing for two or fewer matches", () => {
    expect(totoGroup(2, true)).toBe(0);
    expect(totoGroup(0, false)).toBe(0);
  });
});
