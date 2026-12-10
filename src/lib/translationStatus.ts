export type Messages = { [key: string]: string | Messages };

/** { a: { b: "x" } } becomes { "a.b": "x" }. */
export function flatten(m: Messages, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(m)) {
    const key = prefix === "" ? k : `${prefix}.${k}`;
    if (typeof v === "string") out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

/** Names of the {variables} a text uses, so a translation that drops or renames one is caught before it breaks a page. */
export function variablesOf(text: string): string[] {
  return [...new Set([...text.matchAll(/\{\s*(\w+)\s*[,}]/g)].map((m) => m[1] ?? ""))].sort();
}

export type LanguageReport = {
  total: number;
  translated: number;
  /** In English but not in this language. */
  missing: string[];
  /** Present but blank. */
  empty: string[];
  /** Uses different {variables} than the English text. */
  brokenVariables: string[];
  /** Identical to the English text and made of real words: possibly never translated. A hint, not an error. */
  sameAsEnglish: string[];
  /** In this language but not in English: harmless, probably left over. */
  extra: string[];
};

export function compareLanguage(base: Messages, other: Messages): LanguageReport {
  const a = flatten(base);
  const b = flatten(other);
  const missing: string[] = [];
  const empty: string[] = [];
  const brokenVariables: string[] = [];
  const sameAsEnglish: string[] = [];
  for (const [key, english] of Object.entries(a)) {
    const text = b[key];
    if (text === undefined) missing.push(key);
    else if (text.trim() === "" && english.trim() !== "") empty.push(key);
    else {
      if (variablesOf(english).join("|") !== variablesOf(text).join("|")) brokenVariables.push(key);
      if (text === english && /[A-Za-z]{4,}/.test(english.replace(/\{[^}]*\}/g, ""))) sameAsEnglish.push(key);
    }
  }
  const extra = Object.keys(b).filter((k) => a[k] === undefined);
  const total = Object.keys(a).length;
  return { total, translated: total - missing.length - empty.length, missing, empty, brokenVariables, sameAsEnglish, extra };
}

/** Problems that need a fix: missing, blank or broken texts. */
export function problemCount(r: LanguageReport): number {
  return r.missing.length + r.empty.length + r.brokenVariables.length;
}
