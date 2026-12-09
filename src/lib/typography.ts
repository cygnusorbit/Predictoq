import { HEADING_LEVELS, HEADING_WEIGHTS } from "@/lib/settingsDefs";

/** CSS variables for the saved heading sizes and weights. A value that is missing or out of range is skipped, so the built-in look applies. */
export function typographyCss(values: Record<string, string | undefined>): string {
  const decl: string[] = [];
  for (const { tag, size } of HEADING_LEVELS) {
    const px = Number(values[`font.${tag}Size`] ?? size);
    if (Number.isFinite(px) && px >= 10 && px <= 72) decl.push(`--${tag}-size:${Math.round((px / 16) * 10000) / 10000}rem`);
    const weight = values[`font.${tag}Weight`] ?? "600";
    if (HEADING_WEIGHTS.includes(weight)) decl.push(`--${tag}-weight:${weight}`);
  }
  return decl.length > 0 ? `:root{${decl.join(";")}}` : "";
}
