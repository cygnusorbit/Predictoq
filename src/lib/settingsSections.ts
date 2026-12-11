import { can, type Permission, type Role } from "@/lib/auth/roles";
import { categorisedDefs, groupSlug, HIDDEN_GROUPS, SETTING_CATEGORIES, type SettingCategory } from "@/lib/settingsDefs";

/** A second-row tab that holds several sections, shown as a third tab row. */
export type ParentTab = { slug: string; labelKey: string; label: string };

export type SectionDef = { category: SettingCategory; slug: string; href: string; permission: Permission; labelKey: string; label: string; group?: string; /** Slug of its parent tab in PARENT_TABS. */ parent?: string };

/** Second-row tabs that hold several sections, by slug. */
export const PARENT_TABS: Record<string, ParentTab> = {
  users: { slug: "users", labelKey: "admin.nav.users", label: "Users" },
};

/** Sections grouped under one second-row tab: section slug -> parent tab slug. */
export const SECTION_PARENT: Record<string, string> = {
  "team-members": "users",
  "add-team-member": "users",
  "customer-login": "users",
  "members-only": "users",
};

/** Admin pages shown as Settings tabs. Security stays at /admin/security: every member needs it, also before two-step is set up. */
export const PAGE_SECTIONS: SectionDef[] = [
  { category: "general", slug: "team-members", href: "/admin/settings/users", permission: "users.view", labelKey: "admin.users.membersTitle", label: "Team members" },
  { category: "general", slug: "add-team-member", href: "/admin/settings/users?view=add", permission: "users.manage", labelKey: "admin.users.addTitle", label: "Add team member" },
  { category: "general", slug: "security", href: "/admin/security", permission: "admin.view", labelKey: "admin.nav.security", label: "Security" },
  { category: "general", slug: "audit-log", href: "/admin/settings/audit", permission: "audit.view", labelKey: "admin.nav.audit", label: "Audit log" },
  { category: "general", slug: "languages", href: "/admin/settings/languages", permission: "settings.edit", labelKey: "admin.nav.languages", label: "Languages" },
  { category: "general", slug: "theme", href: "/admin/settings/theme", permission: "settings.edit", labelKey: "admin.nav.theme", label: "Theme" },
  { category: "lottery", slug: "lottery-data", href: "/admin/settings/lottery-data", permission: "settings.edit", labelKey: "admin.nav.lotteryData", label: "Lottery data" },
  { category: "general", slug: "ticker", href: "/admin/settings/ticker", permission: "settings.edit", labelKey: "admin.nav.ticker", label: "Ticker" },
  { category: "website", slug: "pages", href: "/admin/settings/pages", permission: "pages.view", labelKey: "admin.nav.pages", label: "Pages" },
  { category: "website", slug: "blog", href: "/admin/settings/posts", permission: "pages.view", labelKey: "admin.nav.posts", label: "Blog" },
  { category: "website", slug: "sections", href: "/admin/settings/sections", permission: "pages.view", labelKey: "admin.nav.sections", label: "Sections" },
  { category: "website", slug: "media", href: "/admin/settings/media", permission: "pages.view", labelKey: "admin.nav.media", label: "Media" },
  { category: "website", slug: "menus", href: "/admin/settings/menus", permission: "menus.edit", labelKey: "admin.nav.menus", label: "Menus" },
];

/** Tab order inside each Settings tab. settingsTabs.test.ts fails while a section is missing here. */
export const SECTION_ORDER: Record<SettingCategory, string[]> = {
  general: ["site", "ticker", "team-sign-in", "team-members", "add-team-member", "customer-login", "members-only", "security", "audit-log", "languages", "theme", "fonts", "my-dashboard"],
  markets: ["market-pages", "alerts-and-accuracy"],
  lottery: ["lottery-pages", "lottery-games", "lottery-results", "lottery-picks", "lottery-data"],
  website: ["pages", "blog", "sections", "media", "menus", "builder-settings"],
};

/** Every Settings section, settings groups and pages together, in tab order. */
export function settingsSections(): SectionDef[] {
  const groups = categorisedDefs(HIDDEN_GROUPS).flatMap(({ category, groups: gs }) =>
    gs.map(({ group }): SectionDef => {
      const slug = groupSlug(group);
      return { category, slug, href: `/admin/settings?tab=${category}&section=${slug}`, permission: "settings.edit", labelKey: `admin.settingsGroup.${slug.replace(/-/g, "_")}`, label: group, group };
    }),
  );
  const all = [...groups, ...PAGE_SECTIONS].map((s): SectionDef => {
    const parent = SECTION_PARENT[s.slug];
    return parent ? { ...s, parent } : s;
  });
  const rank = (s: SectionDef) => {
    const i = SECTION_ORDER[s.category].indexOf(s.slug);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return SETTING_CATEGORIES.flatMap((c) => all.filter((s) => s.category === c).sort((a, b) => rank(a) - rank(b)));
}

/** The sections this role may open. */
export function sectionsFor(role: Role): SectionDef[] {
  return settingsSections().filter((s) => can(role, s.permission));
}
