import type { T } from "@/lib/t";

/** Translate an admin text. When the key has no text in any language yet, show the English fallback instead of the raw key. */
export const tr = (t: T, key: string, fallback: string, vars?: Record<string, string | number>): string => {
  // A text may keep a {hole} for the browser to fill later (client components). Pass each hole back as itself so the formatter does not fail.
  const holes: Record<string, string> = {};
  if (!vars) for (const m of fallback.matchAll(/\{(\w+)\}/g)) holes[m[1]!] = m[0];
  const out = t(key, vars ?? holes);
  if (out !== key) return out;
  return vars ? fallback.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : fallback;
};
