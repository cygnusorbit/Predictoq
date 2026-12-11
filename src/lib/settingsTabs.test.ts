import { describe, expect, it } from "vitest";
import { categorisedDefs, categoryOf, findDef, GROUP_CATEGORY, groupSlug, groupedDefs, HIDDEN_GROUPS } from "@/lib/settingsDefs";
import { pickSection } from "@/lib/settingsNav";
import { PAGE_SECTIONS, SECTION_ORDER, SECTION_PARENT, sectionsFor, settingsSections } from "@/lib/settingsSections";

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

describe("settings categories", () => {
  it("puts every shown group in one of the three tabs", () => {
    for (const g of groupedDefs(HIDDEN_GROUPS)) expect(Object.keys(GROUP_CATEGORY)).toContain(g.group);
  });
  it("shows General, Markets and Lottery in that order, none empty", () => {
    const cats = categorisedDefs(HIDDEN_GROUPS);
    expect(cats.map((c) => c.category)).toEqual(["general", "markets", "lottery", "website"]);
    expect(cats.every((c) => c.groups.length > 0)).toBe(true);
  });
  it("keeps every shown setting on exactly one tab", () => {
    const shown = categorisedDefs(HIDDEN_GROUPS).flatMap((c) => c.groups.flatMap((g) => g.defs.map((d) => d.key)));
    const all = groupedDefs(HIDDEN_GROUPS).flatMap((g) => g.defs.map((d) => d.key));
    expect([...shown].sort()).toEqual([...all].sort());
  });
  it("sorts market and lottery switches into their own tabs", () => {
    const tabOf = (key: string) => categoryOf(findDef(key)!.group);
    expect(tabOf("modules.markets")).toBe("markets");
    expect(tabOf("modules.library")).toBe("markets");
    expect(tabOf("site.sparklines")).toBe("markets");
    expect(tabOf("alerts.threshold")).toBe("markets");
    expect(tabOf("modules.lottery")).toBe("lottery");
    expect(tabOf("lottery.picksSets")).toBe("lottery");
    expect(tabOf("lottery.game.sg_toto")).toBe("lottery");
    expect(tabOf("site.maintenance")).toBe("general");
    expect(tabOf("site.ticker")).toBe("general");
    expect(tabOf("login.google")).toBe("general");
  });
});

describe("settings sections and pages", () => {
  const slugs = (role: Parameters<typeof sectionsFor>[0]) => sectionsFor(role).map((s) => s.slug);
  it("lists every section once, each in the tab order", () => {
    const all = settingsSections();
    expect(new Set(all.map((s) => s.slug)).size).toBe(all.length);
    for (const s of all) expect(SECTION_ORDER[s.category]).toContain(s.slug);
  });
  it("puts the moved pages where the owner asked", () => {
    const inTab = (c: string) => settingsSections().filter((s) => s.category === c).map((s) => s.slug);
    expect(inTab("general")).toEqual(["site", "ticker", "team-sign-in", "team-members", "add-team-member", "customer-login", "members-only", "security", "audit-log", "languages", "theme", "fonts", "my-dashboard"]);
    expect(inTab("website")).toEqual(["pages", "blog", "sections", "media", "menus", "builder-settings"]);
    expect(inTab("markets")).toEqual(["market-pages", "alerts-and-accuracy"]);
    expect(inTab("lottery")).toEqual(["lottery-pages", "lottery-games", "lottery-results", "lottery-picks", "lottery-data"]);
  });
  it("shows each member only the sections their role may open", () => {
    expect(slugs("owner")).toEqual(settingsSections().map((s) => s.slug));
    expect(slugs("support")).toEqual(["team-members", "security"]);
    expect(slugs("admin")).not.toContain("add-team-member");
    expect(slugs("analyst")).toEqual(["security", "audit-log"]);
    expect(slugs("publisher")).toEqual(["security", "pages", "blog", "sections", "media", "menus"]);
    expect(slugs("editor")).toEqual(["security", "pages", "blog", "sections", "media"]);
    expect(slugs("customer")).toEqual([]);
  });
  it("keeps Security at /admin/security, reachable before two-step is set up", () => {
    expect(PAGE_SECTIONS.find((s) => s.slug === "security")?.href).toBe("/admin/security");
  });
  it("opens the asked section, old one-group links and the moved pages", () => {
    const all = settingsSections();
    const open = (path: string, tab: string | null, section: string | null, view: string | null = null) => pickSection(all, path, tab, section, view)?.slug;
    expect(open("/admin/settings", "general", "fonts")).toBe("fonts");
    expect(open("/admin/settings", "lottery", null)).toBe("lottery-pages");
    expect(open("/admin/settings", "markets", "no-such")).toBe("market-pages");
    expect(open("/admin/settings", null, null)).toBe("site");
    expect(open("/admin/settings", "lottery-picks", null)).toBe("lottery-picks");
    expect(open("/admin/settings", "languages", null)).toBe("languages");
    expect(open("/admin/settings/theme", null, null)).toBe("theme");
    expect(open("/admin/settings/lottery-data", null, null)).toBe("lottery-data");
    expect(open("/admin/settings/users", null, null)).toBe("team-members");
    expect(open("/admin/settings/pages/new", null, null)).toBe("pages");
    expect(open("/admin/settings/posts", null, null)).toBe("blog");
    expect(open("/admin/settings/ticker", null, null)).toBe("ticker");
    expect(open("/admin/settings", "website", "builder-settings")).toBe("builder-settings");
    expect(open("/admin/settings/no-such-page", null, null)).toBe(undefined);
    // "Settings" with no tab opens the first tab that shows the Settings tabs, never the standalone Security page.
    const firstFor = (role: Parameters<typeof sectionsFor>[0]) => pickSection(sectionsFor(role), "/admin/settings", null, null)?.slug;
    expect(firstFor("owner")).toBe("site");
    expect(firstFor("publisher")).toBe("pages");
    expect(firstFor("editor")).toBe("pages");
    expect(firstFor("support")).toBe("team-members");
    expect(firstFor("analyst")).toBe("audit-log");
    expect(open("/admin/settings/users", null, null, "add")).toBe("add-team-member");
    expect(open("/admin/settings/users", null, null, "no-such")).toBe("team-members");
    expect(open("/admin/settings", "general", "customer-login")).toBe("customer-login");
    expect(open("/admin/settings", "general", "users")).toBe("team-members");
  });
  it("groups Team members, Add team member, Customer login and Members only under Users", () => {
    expect(settingsSections().filter((s) => s.parent === "users").map((s) => s.slug)).toEqual(["team-members", "add-team-member", "customer-login", "members-only"]);
    for (const slug of Object.keys(SECTION_PARENT)) expect(settingsSections().map((s) => s.slug)).toContain(slug);
  });
});
