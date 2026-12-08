import { readFileSync } from "node:fs";
import { createTranslator } from "use-intl/core";

type Messages = { [key: string]: string | Messages };
export type MessageSource = Record<string, Messages>;

const load = (lang: string): Messages =>
  JSON.parse(readFileSync(new URL(`../../messages/${lang}.json`, import.meta.url), "utf8")) as Messages;

function loadFromFiles(locale: string): MessageSource {
  const source: MessageSource = { en: load("en") };
  if (locale !== "en") {
    try {
      source[locale] = load(locale);
    } catch {
      // Unknown language: English only.
    }
  }
  return source;
}

/** Overlay `override` on `base`; anything missing in `override` stays English. */
export function mergeMessages(base: Messages, override: Messages = {}): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(override)) {
    const b = base[k];
    out[k] = typeof v === "object" && typeof b === "object" ? mergeMessages(b, v) : v;
  }
  return out;
}

export function getTranslator(
  locale: string,
  source: MessageSource = loadFromFiles(locale),
): (key: string, vars?: Record<string, string | number>) => string {
  const en = source.en ?? {};
  const messages = mergeMessages(en, source[locale] ?? {});
  const t = createTranslator({ locale, messages });
  return (key, vars) => (t as unknown as (k: string, v?: Record<string, string | number>) => string)(key, vars);
}
