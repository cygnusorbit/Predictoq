import { describe, expect, it } from "vitest";
import { ALL_GAMES, ARCHIVE_GAMES, ARCHIVE_SOURCES, archiveSettingKey, countedStatuses, DRAW_STATUS } from "@/lib/lottery/countries";
import { findDef, groupedDefs, HIDDEN_GROUPS, LOTTERY_ARCHIVE_GROUP, SETTING_DEFS } from "@/lib/settingsDefs";

describe("third-party archive switch", () => {
  it("counts only official draws while the switch is off or missing", () => {
    expect(countedStatuses("th_glo", undefined)).toEqual([DRAW_STATUS.official]);
    expect(countedStatuses("th_glo", "0")).toEqual([DRAW_STATUS.official]);
    expect(countedStatuses("th_glo", "")).toEqual([DRAW_STATUS.official]);
  });
  it("adds the archive only when the switch is exactly 1", () => {
    expect(countedStatuses("th_glo", "1")).toEqual([DRAW_STATUS.official, DRAW_STATUS.archive]);
    expect(countedStatuses("th_glo", "true")).toEqual([DRAW_STATUS.official]);
  });
  it("never adds an archive to a game that has none", () => {
    for (const g of ALL_GAMES.filter((c) => !ARCHIVE_GAMES.includes(c))) expect(countedStatuses(g, "1")).toEqual([DRAW_STATUS.official]);
  });
  it("keeps the Thai archive under the Thai Government Lottery", () => {
    expect(ARCHIVE_GAMES).toEqual(["th_glo"]);
  });
  it("credits every archive with its source and licence links", () => {
    for (const g of ARCHIVE_GAMES) {
      const s = ARCHIVE_SOURCES[g];
      expect(s?.name).toBeTruthy();
      expect(s?.licence).toBeTruthy();
      expect(s?.url.startsWith("https://")).toBe(true);
      expect(s?.licenceUrl.startsWith("https://")).toBe(true);
    }
    expect(Object.keys(ARCHIVE_SOURCES).sort()).toEqual([...ARCHIVE_GAMES].sort());
  });
  it("has one off-by-default switch per archive game, kept off the general Settings page", () => {
    for (const g of ARCHIVE_GAMES) {
      const d = findDef(archiveSettingKey(g));
      expect(d?.kind).toBe("bool");
      expect(d?.factory).toBe("0");
      expect(d?.group).toBe(LOTTERY_ARCHIVE_GROUP);
    }
    expect(SETTING_DEFS.filter((d) => d.group === LOTTERY_ARCHIVE_GROUP)).toHaveLength(ARCHIVE_GAMES.length);
    expect(HIDDEN_GROUPS).toContain(LOTTERY_ARCHIVE_GROUP);
    expect(groupedDefs(HIDDEN_GROUPS).some((g) => g.group === LOTTERY_ARCHIVE_GROUP)).toBe(false);
  });
});
