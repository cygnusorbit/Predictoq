import { describe, expect, it } from "vitest";
import { SETTING_DEFS } from "@/lib/settingsDefs";
import { typographyCss } from "@/lib/typography";

describe("typographyCss", () => {
  it("turns px into rem and keeps the weight", () => {
    const css = typographyCss({ "font.h1Size": "32", "font.h1Weight": "700" });
    expect(css).toContain("--h1-size:2rem");
    expect(css).toContain("--h1-weight:700");
  });
  it("gives today's look when nothing is saved", () => {
    const css = typographyCss({});
    expect(css).toContain("--h1-size:1.625rem");
    expect(css).toContain("--h2-size:1.25rem");
    expect(css).toContain("--h3-size:1rem");
  });
  it("skips values that are out of range or not allowed", () => {
    const css = typographyCss({ "font.h2Size": "500", "font.h2Weight": "bold" });
    expect(css).not.toContain("--h2-size:31.25rem");
    expect(css).not.toContain("--h2-weight:bold");
  });
  it("has a size and a weight setting for H1 to H5", () => {
    for (const tag of ["h1", "h2", "h3", "h4", "h5"]) {
      expect(SETTING_DEFS.some((d) => d.key === `font.${tag}Size`)).toBe(true);
      expect(SETTING_DEFS.some((d) => d.key === `font.${tag}Weight`)).toBe(true);
    }
  });
});
