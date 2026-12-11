import { can, type Permission, type Role } from "@/lib/auth/roles";
import { categorisedDefs, groupSlug, HIDDEN_GROUPS, SETTING_CATEGORIES, type SettingCategory } from "@/lib/settingsDefs";

export type SectionDef = { category: SettingCategory; slug: string; href: string; permission: Permission; labelKey: string; label: string; group?: string };

/** Admin pages shown as Settings tabs. Security stays at /admin/security: every member needs it, also before two-step is set up. */
export const PAGE_SECTIONS: SectionDef[] = [
  { category: "general", slug: "users", href: "/admin/settings/users", permission: "users.view", labelKey: "admin.nav.users", label: "Users" },
  { category: "general", slug: "security", href: "/admin/security", permission: "admin.view", labelKey: "admin.nav.security", label: "Security" },
  { category: "general", slug: "audit-log", href: "/admin/settings/audit", permission: "audit.view", labelKey: "admin.nav.audit", label: "Audit log" },
  { category: "general", slug: "languages", href: "/admin/settings/languages", permission: "settings.edit", labelKey: "admin.nav.languages", label: "Languages" },
  { category: "general", slug: "theme", href: "/admin/settings/theme", permission: "settings.edit", labelKey: "admin.nav.theme", label: "Theme" },
  { category: "lottery", slug: "lottery-data", href: "/admin/settings/lottery-data", permission: "settings.edit", labelKey: "admin.nav.lotteryData", label: "Lottery data" },
];

/** Tab order inside each Settings tab. settingsTabs.test.ts fails while a section is missing here. */
export const SECTION_ORDER: Record<SettingCategory, string[]> = {
  general: ["site", "team-sign-in", "users", "security", "audit-log", "languages", "theme", "fonts", "customer-login", "members-only", "my-dashboard", "pages"],
  markets: ["market-pages", "alerts-and-accuracy"],
  lottery: ["lottery-pages", "lottery-games", "lottery-results", "lottery-picks", "lottery-data"],
};

/** Every Settings section, settings groups and pages together, in tab order. */
export function settingsSections(): SectionDef[] {
  const groups = categorisedDefs(HIDDEN_GROUPS).flatMap(({ category, groups: gs }) =>
    gs.map(({ group }): SectionDef => {
      const slug = groupSlug(group);
      return { category, slug, href: `/admin/settings?tab=${category}&section=${slug}`, permission: "settings.edit", labelKey: `admin.settingsGroup.${slug.replace(/-/g, "_")}`, label: group, group };
    }),
  );
  const all = [...groups, ...PAGE_SECTIONS];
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
