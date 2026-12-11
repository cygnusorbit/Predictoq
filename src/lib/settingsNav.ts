import type { SettingCategory } from "@/lib/settingsDefs";

/** One tab under Settings: a settings group on /admin/settings, or an admin page of its own. Safe to use in the browser. */
export type NavSection = { category: SettingCategory; slug: string; href: string; label: string; attention?: string };

const SETTINGS_PATH = "/admin/settings";

/** The open section. On /admin/settings: ?tab= and ?section=, then an old one-group link (?tab=lottery-picks),
 *  then the tab's first section, then the very first. On another page: the section that page belongs to. */
export function pickSection<S extends Pick<NavSection, "category" | "slug" | "href">>(sections: S[], pathname: string, tab: string | null, section: string | null): S | undefined {
  if (pathname !== SETTINGS_PATH) return sections.find((s) => s.href.split("?")[0] === pathname);
  const inTab = sections.filter((s) => s.category === tab);
  return inTab.find((s) => s.slug === section) ?? sections.find((s) => s.slug === tab) ?? inTab[0] ?? sections[0];
}
