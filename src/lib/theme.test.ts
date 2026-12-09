import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPrimary, COLOR_TOKENS, colorIssues, contrastRatio, defaultColors, deriveHover, luminance, MODE_BG, textOn, themeCss } from "@/lib/theme";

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

describe("theme colors", () => {
  const css = readFileSync("src/styles/tokens.css", "utf8");
  const blockOf = (mode: "dark" | "light"): string =>
    mode === "dark" ? (/:root,\s*\[data-theme="dark"\]\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? "") : (/\[data-theme="light"\]\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? "");

  it("keeps every built-in color equal to tokens.css", () => {
    for (const mode of ["dark", "light"] as const) {
      for (const t of COLOR_TOKENS) {
        const found = new RegExp(`${t.cssVar}:\\s*(#[0-9a-fA-F]{6})`).exec(blockOf(mode))?.[1];
        expect(`${mode} ${t.name} ${found?.toLowerCase()}`).toBe(`${mode} ${t.name} ${t[mode]}`);
      }
    }
  });

  it("accepts the built-in colors in both modes", () => {
    expect(colorIssues("dark", defaultColors("dark"), "#5b8def")).toEqual([]);
    expect(colorIssues("light", defaultColors("light"), "#3a6fd8")).toEqual([]);
  });

  it("refuses text that vanishes into its background", () => {
    const bad = { ...defaultColors("dark"), text: "#0d1016" };
    expect(colorIssues("dark", bad, "#5b8def").length).toBeGreaterThan(0);
  });

  it("refuses a status color that vanishes into the background", () => {
    const bad = { ...defaultColors("light"), warning: "#f4f5f7" };
    expect(colorIssues("light", bad, "#3a6fd8").join(" ")).toContain("Warning");
  });

  it("refuses something that is not a color", () => {
    const bad = { ...defaultColors("dark"), up: "green" };
    expect(colorIssues("dark", bad, "#5b8def").join(" ")).toContain("not a color");
  });

  it("writes css only for saved colors, with the matching text color for secondary", () => {
    expect(themeCss({ dark: {}, light: {} })).toBe("");
    const out = themeCss({ dark: { up: "#00ff88", secondary: "#2dd4bf" }, light: {} });
    expect(out).toContain(':root:root[data-theme="dark"]{--brand-secondary:#2dd4bf;--brand-secondary-text:');
    expect(out).toContain("--up:#00ff88");
    expect(out).not.toContain("light");
  });

  it("ignores a saved value that is not a hex color", () => {
    expect(themeCss({ dark: { up: "red;}body{display:none" }, light: {} })).toBe("");
  });
});

describe("primary button hover follows the primary color", () => {
  it("is lighter on dark and darker on light", () => {
    expect(luminance(deriveHover("#5b8def", "dark")) > luminance("#5b8def")).toBe(true);
    expect(luminance(deriveHover("#5b8def", "light")) < luminance("#5b8def")).toBe(true);
  });
  it("gives the same color every time, and leaves a bad color alone", () => {
    expect(deriveHover("#5b8def", "dark")).toBe(deriveHover("#5b8def", "dark"));
    expect(deriveHover("not-a-color", "dark")).toBe("not-a-color");
  });
  it("is readable against the page for a typical primary in both modes", () => {
    for (const mode of ["dark", "light"] as const) {
      const colors = { ...defaultColors(mode), primaryHover: deriveHover("#3a6fd8", mode) };
      expect(colorIssues(mode, colors, "#3a6fd8")).toEqual([]);
    }
  });
});
