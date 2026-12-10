import { describe, expect, it } from "vitest";
import { ALL_GAMES, flagEmoji, gameAccessOf, gameSettingKey } from "@/lib/lottery/countries";
import { findDef, SETTING_DEFS } from "@/lib/settingsDefs";

describe("flag emoji", () => {
  it("turns a two-letter code into its flag", () => {
    expect(flagEmoji("sg")).toBe("\u{1F1F8}\u{1F1EC}");
    expect(flagEmoji("TH")).toBe("\u{1F1F9}\u{1F1ED}");
    expect(flagEmoji("my")).toBe("\u{1F1F2}\u{1F1FE}");
  });
  it("gives nothing for a bad code", () => {
    expect(flagEmoji("")).toBe("");
    expect(flagEmoji("sgp")).toBe("");
    expect(flagEmoji("1x")).toBe("");
  });
});

describe("per-game admin switch", () => {
  it("is on unless the setting is exactly 0", () => {
    expect(gameAccessOf(undefined, false)).toBe("on");
    expect(gameAccessOf("1", false)).toBe("on");
    expect(gameAccessOf("0", false)).toBe("off");
  });
  it("lets a signed-in team member preview a switched-off game", () => {
    expect(gameAccessOf("0", true)).toBe("preview");
    expect(gameAccessOf("1", true)).toBe("on");
  });
  it("has one on-by-default switch for every game", () => {
    for (const g of ALL_GAMES) {
      const d = findDef(gameSettingKey(g));
      expect(d?.kind).toBe("bool");
      expect(d?.factory).toBe("1");
      expect(d?.group).toBe("Lottery games");
    }
    expect(SETTING_DEFS.filter((d) => d.group === "Lottery games")).toHaveLength(ALL_GAMES.length);
  });
});
