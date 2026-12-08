import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPrimary, contrastRatio, MODE_BG, textOn } from "@/lib/theme";

describe("theme", () => {
  it("knows the extreme contrast ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("picks the more readable text color", () => {
    expect(textOn("#1a3a8a").css).toBe("rgb(255 255 255)");
    expect(textOn("#f2d64b").css).toBe("rgb(0 0 0)");
  });

  it("accepts the placeholder primary in both modes", () => {
    expect(checkPrimary("#5b8def", "dark").ok).toBe(true);
    expect(checkPrimary("#3a6fd8", "light").ok).toBe(true);
  });

  it("refuses a primary that disappears into the background", () => {
    const r = checkPrimary("#101820", "dark");
    expect(r.ok).toBe(false);
  });

  it("refuses a primary that vanishes into the light background", () => {
    const r = checkPrimary("#f0f0f0", "light");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("light background");
  });

  it("always finds readable button text for any mid color", () => {
    expect(textOn("#808080").ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("refuses text that is not a hex color", () => {
    expect(checkPrimary("blue", "dark").ok).toBe(false);
  });

  it("keeps MODE_BG equal to the --bg tokens", () => {
    const css = readFileSync("src/styles/tokens.css", "utf8");
    const dark = /:root,\s*\[data-theme="dark"\]\s*\{[\s\S]*?--bg:\s*(#[0-9a-f]{6})/i.exec(css)?.[1];
    const light = /\[data-theme="light"\]\s*\{[\s\S]*?--bg:\s*(#[0-9a-f]{6})/i.exec(css)?.[1];
    expect(dark?.toLowerCase()).toBe(MODE_BG.dark);
    expect(light?.toLowerCase()).toBe(MODE_BG.light);
  });
});
