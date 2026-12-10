import { readdirSync } from "node:fs";
import path from "node:path";
import en from "../../messages/en.json";
import th from "../../messages/th.json";
import { LANGUAGES } from "@/lib/languages";
import { getSettingValues } from "@/lib/settings";
import { compareLanguage, problemCount, type LanguageReport, type Messages } from "@/lib/translationStatus";
import { listNotes } from "@/lib/tickerNotesDb";

const FILES: Record<string, Messages> = { en: en as Messages, th: th as Messages };

export type LanguageRow = {
  code: string;
  name: string;
  native: string;
  setting: string | null;
  enabled: boolean;
  report: LanguageReport | null;
};

export type Overview = {
  languages: LanguageRow[];
  /** Switched-on ticker notes with no Thai text, counted only while Thai is on. */
  notesWithoutThai: number;
  /** messages/<code>.json files nobody registered in code. */
  unregistered: string[];
  /** Number of things that need a person: shown as the red dot in the admin menu. */
  attention: number;
};

function unregisteredFiles(): string[] {
  try {
    return readdirSync(path.join(process.cwd(), "messages"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -".json".length))
      .filter((code) => !LANGUAGES.some((l) => l.code === code))
      .sort();
  } catch {
    return [];
  }
}

export async function languageOverview(): Promise<Overview> {
  const [s, notes] = await Promise.all([getSettingValues(), listNotes()]);
  const base = FILES.en ?? {};
  const languages = LANGUAGES.map((l): LanguageRow => ({
    code: l.code,
    name: l.name,
    native: l.native,
    setting: l.setting,
    enabled: l.setting === null ? true : s[l.setting] === "1",
    report: l.code === "en" ? null : compareLanguage(base, FILES[l.code] ?? {}),
  }));
  const thaiOn = languages.some((l) => l.code === "th" && l.enabled);
  const notesWithoutThai = thaiOn ? notes.filter((n) => n.enabled === 1 && n.textTh.trim() === "").length : 0;
  const unregistered = unregisteredFiles();
  const attention =
    languages.reduce((sum, l) => sum + (l.enabled && l.report ? problemCount(l.report) : 0), 0) + notesWithoutThai + unregistered.length;
  return { languages, notesWithoutThai, unregistered, attention };
}
