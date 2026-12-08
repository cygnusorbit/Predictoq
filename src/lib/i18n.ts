import { createTranslator } from "use-intl/core";
import en from "../../messages/en.json";
import th from "../../messages/th.json";

type Messages = { [key: string]: string | Messages };
export type MessageSource = Record<string, Messages>;

// Static imports so this works in tsx scripts, tests and the Next.js bundle alike.
const BUNDLED: MessageSource = { en: en as Messages, th: th as Messages };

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
  source: MessageSource = BUNDLED,
): (key: string, vars?: Record<string, string | number>) => string {
  const base = source.en ?? {};
  const messages = mergeMessages(base, source[locale] ?? {});
  const t = createTranslator({ locale, messages });
  return (key, vars) => (t as unknown as (k: string, v?: Record<string, string | number>) => string)(key, vars);
}
