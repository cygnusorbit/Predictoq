import { cookies } from "next/headers";
import { getTranslator } from "@/lib/i18n";
import { LANG_COOKIE, resolveLocale, type Locale } from "@/lib/locale";
import { getSettingValues } from "@/lib/settings";

export type T = (key: string, vars?: Record<string, string | number>) => string;

export async function getLocale(): Promise<Locale> {
  const [jar, s] = await Promise.all([cookies(), getSettingValues()]);
  return resolveLocale(jar.get(LANG_COOKIE)?.value, s["lang.th"] === "1");
}

/** Translator for this request's language. Missing Thai text falls back to English. */
export async function getT(): Promise<T> {
  return getTranslator(await getLocale());
}
