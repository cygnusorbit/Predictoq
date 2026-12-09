/** Page backgrounds. Must match --bg in src/styles/tokens.css (a test checks this). */
export const MODE_BG = { dark: "#0b0e13", light: "#f5f6f8" } as const;
export type Mode = keyof typeof MODE_BG;

/** Placeholder primary until the owner chooses. Matches --brand-primary in the dark theme. */
export const DEFAULT_PRIMARY = "#5b8def";

export const MIN_TEXT_CONTRAST = 4.5; // WCAG AA, normal text
export const MIN_UI_CONTRAST = 3; // WCAG AA, buttons and other interface parts

const HEX = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value: string): boolean {
  return HEX.test(value);
}

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Mixes a color toward a target by `amount` (0 to 1). */
function mixToward(hex: string, target: [number, number, number], amount: number): string {
  const out = channels(hex).map((v, i) => Math.round(v + ((target[i] ?? v) - v) * amount));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Hover color for primary buttons when the admin has not set one: lighter than the primary on dark, darker on light. */
export function deriveHover(primary: string, mode: Mode): string {
  return isHexColor(primary) ? (mode === "dark" ? mixToward(primary, [255, 255, 255], 0.2) : mixToward(primary, [0, 0, 0], 0.2)) : primary;
}

const WHITE = "#ffffff";
const BLACK = "#000000";

/** Text color for buttons on the primary color: whichever of white or black reads better. */
export function textOn(primary: string): { css: string; ratio: number } {
  const white = contrastRatio(primary, WHITE);
  const black = contrastRatio(primary, BLACK);
  return white >= black ? { css: "rgb(255 255 255)", ratio: white } : { css: "rgb(0 0 0)", ratio: black };
}

export type PrimaryCheck = { ok: true; textCss: string; textRatio: number; uiRatio: number } | { ok: false; error: string };

/** A primary color is refused when its button text or the color itself would be hard to read. `bg` is the page background to test against (default: the built-in one). */
export function checkPrimary(primary: string, mode: Mode, bg: string = MODE_BG[mode]): PrimaryCheck {
  if (!isHexColor(primary)) return { ok: false, error: "Primary color must look like #5b8def" };
  const text = textOn(primary);
  if (text.ratio < MIN_TEXT_CONTRAST) {
    return { ok: false, error: `Button text on this color has contrast ${text.ratio.toFixed(1)}:1. It needs at least ${MIN_TEXT_CONTRAST}:1.` };
  }
  const ui = contrastRatio(primary, bg);
  if (ui < MIN_UI_CONTRAST) {
    return { ok: false, error: `This color against the ${mode} background has contrast ${ui.toFixed(1)}:1. It needs at least ${MIN_UI_CONTRAST}:1.` };
  }
  return { ok: true, textCss: text.css, textRatio: text.ratio, uiRatio: ui };
}

export type ColorToken = {
  /** Short name used in setting keys: theme.dark.<name> and theme.light.<name>. */
  name: string;
  cssVar: string;
  label: string;
  help: string;
  group: "Brand" | "Status" | "Prize ranks" | "Surfaces" | "States" | "Text";
  /** Built-in values. A test keeps these equal to src/styles/tokens.css. */
  dark: string;
  light: string;
};

export const COLOR_GROUPS = ["Brand", "Status", "Prize ranks", "Surfaces", "States", "Text"] as const;

/** Every color an admin can change per mode. Primary is separate: one value for both modes. */
export const COLOR_TOKENS: ColorToken[] = [
  { name: "secondary", cssVar: "--brand-secondary", label: "Secondary color", help: "Highlights, such as matched numbers and chips.", group: "Brand", dark: "#2dd4bf", light: "#0f9d8a" },
  { name: "primaryHover", cssVar: "--brand-primary-hover", label: "Primary button hover", help: "Primary buttons (Search, Save, Upload) while the pointer is over them.", group: "Brand", dark: "#7aa2f2", light: "#2f5fc2" },
  { name: "up", cssVar: "--up", label: "Up / good", help: "Gains, wins, success and the Official data badge.", group: "Status", dark: "#2ebd85", light: "#0f9d6b" },
  { name: "down", cssVar: "--down", label: "Down / problem", help: "Losses, errors and zero counts.", group: "Status", dark: "#f6465d", light: "#d6283f" },
  { name: "warning", cssVar: "--warning", label: "Warning", help: "Cautions and watch items.", group: "Status", dark: "#f0b429", light: "#b7791f" },
  { name: "info", cssVar: "--info", label: "Info", help: "Neutral information.", group: "Status", dark: "#5b8def", light: "#3a6fd8" },
  { name: "bg", cssVar: "--bg", label: "Page background", help: "Behind everything.", group: "Surfaces", dark: "#0b0e13", light: "#f5f6f8" },
  { name: "surface", cssVar: "--surface", label: "Panel", help: "Panels and cards.", group: "Surfaces", dark: "#12161d", light: "#ffffff" },
  { name: "surface2", cssVar: "--surface-2", label: "Raised panel", help: "Fields, chips and rows on a panel.", group: "Surfaces", dark: "#181d26", light: "#eef0f4" },
  { name: "border", cssVar: "--border", label: "Border", help: "Thin lines around panels and fields.", group: "Surfaces", dark: "#252b36", light: "#d9dde5" },
  { name: "hover", cssVar: "--hover", label: "Hover", help: "Background when the pointer is over a button or clickable number.", group: "States", dark: "#1f2530", light: "#e4e7ed" },
  { name: "active", cssVar: "--active", label: "Pressed", help: "Background while a button or clickable number is pressed.", group: "States", dark: "#2a313d", light: "#d6dae2" },
  { name: "text", cssVar: "--text", label: "Text", help: "Main text.", group: "Text", dark: "#e8ebf0", light: "#14181f" },
  { name: "textMuted", cssVar: "--text-muted", label: "Muted text", help: "Labels and notes.", group: "Text", dark: "#8b94a3", light: "#5b6574" },
  { name: "prizeFirst", cssVar: "--prize-first", label: "First prize", help: "Shared colour. Outline of the First prize chip and the Prize column tag in the 4D search, and the Prize column tag for Thailand First prize.", group: "Prize ranks", dark: "#f5c542", light: "#a67c00" },
  { name: "prizeSecond", cssVar: "--prize-second", label: "Second prize", help: "Shared colour. Outline of the Second prize chip and the Prize column tag in the 4D search, and the Prize column tag for Thailand Second prize.", group: "Prize ranks", dark: "#c3cad5", light: "#667085" },
  { name: "prizeThird", cssVar: "--prize-third", label: "Third prize", help: "Shared colour. Outline of the Third prize chip and the Prize column tag in the 4D search, and the Prize column tag for Thailand Third prize.", group: "Prize ranks", dark: "#d98f4e", light: "#a15c1f" },
  { name: "prizeStarter", cssVar: "--prize-starter", label: "Starter prize", help: "Outline of the Starter chip and the Prize column tag in the 4D search.", group: "Prize ranks", dark: "#a78bfa", light: "#6d4ae0" },
  { name: "prizeConsolation", cssVar: "--prize-consolation", label: "Consolation prize", help: "Outline of the Consolation chip and the Prize column tag in the 4D search.", group: "Prize ranks", dark: "#2dd4bf", light: "#0f8b7d" },
];

export type ColorSet = Record<string, string>;

export const colorKey = (mode: Mode, name: string): string => `theme.${mode}.${name}`;

export function defaultColors(mode: Mode): ColorSet {
  return Object.fromEntries(COLOR_TOKENS.map((t) => [t.name, t[mode]]));
}

const MODES: Mode[] = ["dark", "light"];
const labelOf = (name: string): string => COLOR_TOKENS.find((t) => t.name === name)?.label ?? name;

/** Readability problems for one mode, as plain sentences. Empty means the colors are fine to save. */
export function colorIssues(mode: Mode, colors: ColorSet, primary: string): string[] {
  const all: ColorSet = { ...defaultColors(mode), ...colors };
  const issues: string[] = [];
  for (const [name, value] of Object.entries(all)) {
    if (!isHexColor(value)) issues.push(`${mode}: ${labelOf(name)} is not a color like #5b8def.`);
  }
  if (!isHexColor(primary)) issues.push("Primary color is not a color like #5b8def.");
  if (issues.length > 0) return issues;
  const need = (fg: string, bg: string, min: number): void => {
    const ratio = contrastRatio(all[fg] ?? "", all[bg] ?? "");
    if (ratio < min) issues.push(`${mode}: ${labelOf(fg)} on ${labelOf(bg).toLowerCase()} has contrast ${ratio.toFixed(1)}:1. It needs at least ${min}:1.`);
  };
  for (const bg of ["bg", "surface", "surface2"]) {
    need("text", bg, MIN_TEXT_CONTRAST);
    need("textMuted", bg, MIN_TEXT_CONTRAST);
  }
  for (const bg of ["hover", "active"]) need("text", bg, MIN_TEXT_CONTRAST);
  for (const fg of ["secondary", "primaryHover", "up", "down", "warning", "info", "prizeFirst", "prizeSecond", "prizeThird", "prizeStarter", "prizeConsolation"]) need(fg, "bg", MIN_UI_CONTRAST);
  const check = checkPrimary(primary, mode, all.bg);
  if (!check.ok) issues.push(`${mode}: ${check.error}`);
  return issues;
}

/** CSS that applies the saved colors on top of tokens.css. Values are checked as hex again here. */
export function themeCss(overrides: Record<Mode, ColorSet>): string {
  const blocks: string[] = [];
  for (const mode of MODES) {
    const decl: string[] = [];
    for (const t of COLOR_TOKENS) {
      const v = overrides[mode][t.name];
      if (v === undefined || !isHexColor(v)) continue;
      decl.push(`${t.cssVar}:${v}`);
      if (t.name === "secondary") decl.push(`--brand-secondary-text:${textOn(v).css}`);
      if (t.name === "primaryHover") decl.push(`--brand-primary-hover-text:${textOn(v).css}`);
    }
    if (decl.length > 0) blocks.push(`:root:root[data-theme="${mode}"]{${decl.join(";")}}`);
  }
  return blocks.join("\n");
}
