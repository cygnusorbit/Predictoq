import { tr } from "@/lib/adminT";
import type { T } from "@/lib/t";
import { groupSlug, type SettingCategory, type SettingDef } from "@/lib/settingsDefs";
import { isEndedGame } from "@/lib/lottery/countries";

const idOf = (key: string): string => key.replace(/\./g, "_");
const FONT = /^font\.(h[1-5])(Size|Weight)$/;
const GAME = /^lottery\.game\.(.+)$/;
const NOTES: Record<string, string> = {
  "Used when alerts are built": "usedWhenAlerts",
  "Used by the scan report": "usedByScan",
  "Not connected yet": "notConnected",
  "Draft translation, needs a native review": "draftTranslation",
};

/** Name of a lottery game switch: the public game name, plus a note for the history-only game. */
function gameName(t: T, code: string, fallback: string): string {
  const name = tr(t, `app.lottery.games.${code}`, fallback);
  return isEndedGame(code) ? `${name} (${tr(t, "admin.settingsDef.historyOnly", "history only")})` : name;
}

/** English text stays in the definitions; this looks up the text in the visitor's language and falls back to English. */
export function defLabel(t: T, d: SettingDef): string {
  const font = FONT.exec(d.key);
  if (font) return tr(t, `admin.settingsDef.font${font[2]}.label`, d.label, { tag: font[1]!.toUpperCase() });
  const game = GAME.exec(d.key);
  if (game) return gameName(t, game[1]!, d.label);
  return tr(t, `admin.settingsDef.${idOf(d.key)}.label`, d.label);
}

export function defHelp(t: T, d: SettingDef): string {
  const font = FONT.exec(d.key);
  if (font) return tr(t, `admin.settingsDef.font${font[2]}.help`, d.description, { tag: font[1]!.toUpperCase() });
  if (GAME.test(d.key)) return tr(t, "admin.settingsDef.lotteryGame.help", d.description);
  return tr(t, `admin.settingsDef.${idOf(d.key)}.help`, d.description);
}

/** Label of one option of a "choice" setting, in the visitor's language. Numbers (font weights) read the same in every language and have no text to look up. */
export function optionLabel(t: T, d: SettingDef, value: string): string {
  return /^\d+$/.test(value) ? value : tr(t, `admin.settingsDef.${idOf(d.key)}.options.${value}`, value);
}

export function defNote(t: T, note: string): string {
  const id = NOTES[note];
  return id ? tr(t, `admin.settingsNote.${id}`, note) : note;
}

export function groupLabel(t: T, group: string): string {
  return tr(t, `admin.settingsGroup.${groupSlug(group).replace(/-/g, "_")}`, group);
}

const CATEGORY_NAME: Record<SettingCategory, string> = { general: "General", markets: "Markets", lottery: "Lottery", website: "Website" };

export function categoryLabel(t: T, category: SettingCategory): string {
  return tr(t, `admin.settingsCategory.${category}`, CATEGORY_NAME[category]);
}

export function unitLabel(t: T, unit: string): string {
  return tr(t, `admin.settings.unit.${unit}`, unit);
}
