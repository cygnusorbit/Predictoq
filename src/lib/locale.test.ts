import { describe, expect, it } from "vitest";
import { isLocale, resolveLocale } from "@/lib/locale";
import { getTranslator } from "@/lib/i18n";
import en from "../../messages/en.json";
import th from "../../messages/th.json";

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`)));
}

describe("locale", () => {
  it("accepts only known languages", () => {
    expect(isLocale("th")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("falls back to English for missing, unknown or disabled languages", () => {
    expect(resolveLocale(undefined, true)).toBe("en");
    expect(resolveLocale("xx", true)).toBe("en");
    expect(resolveLocale("th", false)).toBe("en");
    expect(resolveLocale("th", true)).toBe("th");
  });

  it("has a Thai text for every English app text", () => {
    const missing = keys(en.app as Tree).filter((k) => !keys(th.app as Tree).includes(k));
    expect(missing).toEqual([]);
  });

  it("translates and keeps the vars", () => {
    expect(getTranslator("th")("app.login.continueWith", { name: "Google" })).toContain("Google");
    expect(getTranslator("th")("app.nav.markets")).toBe("ตลาด");
    expect(getTranslator("en")("app.nav.markets")).toBe("Markets");
  });
});
