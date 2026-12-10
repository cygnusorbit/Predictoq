/** Languages the site knows. To add one: add messages/<code>.json, then list it here and in locale.ts and i18n.ts. */
export const LANGUAGES = [
  { code: "en", name: "English", native: "English", setting: null },
  { code: "th", name: "Thai", native: "ไทย", setting: "lang.th" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
