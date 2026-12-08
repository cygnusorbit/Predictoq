export const LOCALES = ["en", "th"] as const;
export type Locale = (typeof LOCALES)[number];
export const LANG_COOKIE = "pq_lang";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * The language to show. Falls back to English for a missing or unknown cookie,
 * and for Thai while the admin has Thai switched off.
 */
export function resolveLocale(cookieValue: string | undefined, thaiEnabled: boolean): Locale {
  if (!cookieValue || !isLocale(cookieValue)) return "en";
  if (cookieValue === "th" && !thaiEnabled) return "en";
  return cookieValue;
}
