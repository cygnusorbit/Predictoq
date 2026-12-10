import { describe, expect, it } from "vitest";
import { checkAccuracyRange, findDef, groupedDefs, SETTING_DEFS, validateSetting } from "@/lib/settingsDefs";

const def = (key: string) => {
  const d = findDef(key);
  if (!d) throw new Error(`missing ${key}`);
  return d;
};

describe("accuracy range", () => {
  it("has a maximum of 100 by default and refuses values outside 51 to 100", () => {
    expect(def("alerts.maxAccuracy").factory).toBe("100");
    expect(validateSetting(def("alerts.maxAccuracy"), "95")).toEqual({ ok: true, value: "95" });
    expect(validateSetting(def("alerts.maxAccuracy"), "101").ok).toBe(false);
    expect(validateSetting(def("alerts.maxAccuracy"), "50").ok).toBe(false);
  });
  it("refuses a maximum below the minimum and accepts equal or wider", () => {
    expect(checkAccuracyRange(90, 85)).not.toBeNull();
    expect(checkAccuracyRange(90, 90)).toBeNull();
    expect(checkAccuracyRange(85, 100)).toBeNull();
    expect(checkAccuracyRange(Number.NaN, 100)).not.toBeNull();
  });
});

describe("scan years", () => {
  it("history window defaults to 15 years and must be 1 to 40", () => {
    expect(def("scanner.windowYears").factory).toBe("15");
    expect(validateSetting(def("scanner.windowYears"), "20")).toEqual({ ok: true, value: "20" });
    expect(validateSetting(def("scanner.windowYears"), "0").ok).toBe(false);
    expect(validateSetting(def("scanner.windowYears"), "41").ok).toBe(false);
  });
});

describe("settings", () => {
  it("has unique keys and every factory default is valid", () => {
    expect(new Set(SETTING_DEFS.map((d) => d.key)).size).toBe(SETTING_DEFS.length);
    for (const d of SETTING_DEFS) expect(validateSetting(d, d.factory).ok).toBe(true);
  });

  it("refuses an impossible accuracy threshold", () => {
    expect(validateSetting(def("alerts.threshold"), "150").ok).toBe(false);
    expect(validateSetting(def("alerts.threshold"), "49").ok).toBe(false);
    expect(validateSetting(def("alerts.threshold"), "95")).toEqual({ ok: true, value: "95" });
  });

  it("refuses text where a number is needed", () => {
    expect(validateSetting(def("alerts.minCases"), "abc").ok).toBe(false);
    expect(validateSetting(def("alerts.minCases"), "").ok).toBe(false);
  });

  it("accepts only 1 or 0 for switches", () => {
    expect(validateSetting(def("site.ticker"), "1").ok).toBe(true);
    expect(validateSetting(def("site.ticker"), "yes").ok).toBe(false);
  });

  it("groups settings in order", () => {
    const groups = groupedDefs().map((g) => g.group);
    expect(groups[0]).toBe("Site");
    expect(new Set(groups).size).toBe(groups.length);
  });

  it("keeps the project defaults: threshold 90, min cases 30, customer logins off", () => {
    expect(def("alerts.threshold").factory).toBe("90");
    expect(def("alerts.minCases").factory).toBe("30");
    for (const d of SETTING_DEFS.filter((x) => x.key.startsWith("login."))) expect(d.factory).toBe("0");
  });

  it("requires two-step sign-in for the team by default", () => {
    expect(def("admin.twoStep").kind).toBe("bool");
    expect(def("admin.twoStep").factory).toBe("0");
  });
});

describe("text and choice settings", () => {
  it("accepts a six-digit hex color and lowercases it", () => {
    expect(validateSetting(def("theme.primary"), "#5B8DEF")).toEqual({ ok: true, value: "#5b8def" });
    expect(validateSetting(def("theme.primary"), "blue").ok).toBe(false);
    expect(validateSetting(def("theme.primary"), "#fff").ok).toBe(false);
  });

  it("limits the app name", () => {
    expect(validateSetting(def("theme.appName"), "").ok).toBe(false);
    expect(validateSetting(def("theme.appName"), "x".repeat(41)).ok).toBe(false);
    expect(validateSetting(def("theme.appName"), "  Predictoq ")).toEqual({ ok: true, value: "Predictoq" });
  });

  it("accepts only listed color modes", () => {
    expect(validateSetting(def("theme.mode"), "light").ok).toBe(true);
    expect(validateSetting(def("theme.mode"), "neon").ok).toBe(false);
  });

  it("keeps Theme out of the general Settings page", () => {
    expect(groupedDefs(["Theme"]).some((g) => g.group === "Theme")).toBe(false);
    expect(groupedDefs().some((g) => g.group === "Theme")).toBe(true);
  });
});

describe("theme color settings", () => {
  it("has a dark and a light setting for every color, defaulting to the built-in value", () => {
    for (const mode of ["dark", "light"] as const) {
      expect(def(`theme.${mode}.up`).group).toBe("Theme");
      expect(def(`theme.${mode}.bg`).factory).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("lowercases a saved color and refuses anything that is not a hex color", () => {
    expect(validateSetting(def("theme.dark.up"), "#00FF88")).toEqual({ ok: true, value: "#00ff88" });
    expect(validateSetting(def("theme.light.down"), "red").ok).toBe(false);
  });
});

describe("scrolling ticker settings", () => {
  it("scrolls by default, with a loop time of 10 to 300 seconds", () => {
    expect(def("site.tickerScroll").factory).toBe("1");
    expect(def("site.tickerSeconds").factory).toBe("40");
    expect(validateSetting(def("site.tickerSeconds"), "60")).toEqual({ ok: true, value: "60" });
    expect(validateSetting(def("site.tickerSeconds"), "9").ok).toBe(false);
    expect(validateSetting(def("site.tickerSeconds"), "301").ok).toBe(false);
  });
});
