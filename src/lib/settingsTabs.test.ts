import { describe, expect, it } from "vitest";
import { groupSlug, groupedDefs, HIDDEN_GROUPS } from "@/lib/settingsDefs";

describe("settings tabs", () => {
  it("makes URL-safe tab names", () => {
    expect(groupSlug("Alerts and accuracy")).toBe("alerts-and-accuracy");
    expect(groupSlug("Team sign-in")).toBe("team-sign-in");
  });
  it("gives every shown group its own unique tab name", () => {
    const slugs = groupedDefs(HIDDEN_GROUPS).map((g) => groupSlug(g.group));
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.every((s) => /^[a-z0-9-]+$/.test(s))).toBe(true);
  });
});
