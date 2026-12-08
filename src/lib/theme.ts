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

const WHITE = "#ffffff";
const BLACK = "#000000";

/** Text color for buttons on the primary color: whichever of white or black reads better. */
export function textOn(primary: string): { css: string; ratio: number } {
  const white = contrastRatio(primary, WHITE);
  const black = contrastRatio(primary, BLACK);
  return white >= black ? { css: "rgb(255 255 255)", ratio: white } : { css: "rgb(0 0 0)", ratio: black };
}

export type PrimaryCheck = { ok: true; textCss: string; textRatio: number; uiRatio: number } | { ok: false; error: string };

/** A primary color is refused when its button text or the color itself would be hard to read. */
export function checkPrimary(primary: string, mode: Mode): PrimaryCheck {
  if (!isHexColor(primary)) return { ok: false, error: "Primary color must look like #5b8def" };
  const text = textOn(primary);
  if (text.ratio < MIN_TEXT_CONTRAST) {
    return { ok: false, error: `Button text on this color has contrast ${text.ratio.toFixed(1)}:1. It needs at least ${MIN_TEXT_CONTRAST}:1.` };
  }
  const ui = contrastRatio(primary, MODE_BG[mode]);
  if (ui < MIN_UI_CONTRAST) {
    return { ok: false, error: `This color against the ${mode} background has contrast ${ui.toFixed(1)}:1. It needs at least ${MIN_UI_CONTRAST}:1.` };
  }
  return { ok: true, textCss: text.css, textRatio: text.ratio, uiRatio: ui };
}
