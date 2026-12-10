import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import th from "../../messages/th.json";
import { LANGUAGES } from "@/lib/languages";
import { LOCALES } from "@/lib/locale";
import { compareLanguage, flatten, problemCount, variablesOf, type Messages } from "@/lib/translationStatus";

const base: Messages = { a: "Hello", b: { c: "Open {name}", d: "{count, plural, one {# draw} other {# draws}}" }, e: "Magnum" };

describe("flatten and variables", () => {
  it("joins nested keys with dots", () => {
    expect(flatten(base)).toEqual({ a: "Hello", "b.c": "Open {name}", "b.d": "{count, plural, one {# draw} other {# draws}}", e: "Magnum" });
  });
  it("reads only the real variables, not plural branches", () => {
    expect(variablesOf("{count, plural, one {# draw} other {# draws}}")).toEqual(["count"]);
    expect(variablesOf("{b} and {a}")).toEqual(["a", "b"]);
    expect(variablesOf("no variables")).toEqual([]);
  });
});

describe("compareLanguage", () => {
  it("finds missing, blank and broken texts", () => {
    const other: Messages = { a: "", b: { c: "เปิด {nom}" } };
    const r = compareLanguage(base, other);
    expect(r.missing).toEqual(["b.d", "e"]);
    expect(r.empty).toEqual(["a"]);
    expect(r.brokenVariables).toEqual(["b.c"]);
    expect(r.translated).toBe(1);
    expect(problemCount(r)).toBe(4);
  });
  it("hints at texts left identical to English, but not short brand-like words or numbers", () => {
    const r = compareLanguage({ a: "Open the page", b: "4D", c: "Hi" }, { a: "Open the page", b: "4D", c: "Hi" });
    expect(r.sameAsEnglish).toEqual(["a"]);
    expect(problemCount(r)).toBe(0);
  });
  it("lists keys that exist only in the other language", () => {
    expect(compareLanguage({ a: "x" }, { a: "y", z: "old" }).extra).toEqual(["z"]);
  });
  it("accepts a complete translation with the same variables in any order", () => {
    const r = compareLanguage({ a: "{x} of {y}" }, { a: "{y} จาก {x}" });
    expect(problemCount(r)).toBe(0);
  });
});

describe("the shipped languages", () => {
  it("registers exactly the locales the site supports", () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual([...LOCALES]);
  });
  it("has no missing, blank or broken Thai text", () => {
    const r = compareLanguage(en as Messages, th as Messages);
    expect({ missing: r.missing, empty: r.empty, broken: r.brokenVariables }).toEqual({ missing: [], empty: [], broken: [] });
  });
});
