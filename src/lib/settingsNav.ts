import type { SettingCategory } from "@/lib/settingsDefs";

/** One tab under Settings: a settings group on /admin/settings, or an admin page of its own. Safe to use in the browser. */
export type NavSection = {
  category: SettingCategory;
  slug: string;
  href: string;
  label: string;
  attention?: string;
  /** Set when this section sits in a third tab row under one second-row tab (for example Users). */
  parent?: string;
  parentLabel?: string;
};

/** The ?view= value of a section's address, or null. */
function viewOf(href: string): string | null {
  return new URLSearchParams(href.split("?")[1] ?? "").get("view");
}

const SETTINGS_PATH = "/admin/settings";

/** The open section. On /admin/settings: ?tab= and ?section= (a parent tab name opens its first section), then an old
 *  one-group link (?tab=lottery-picks), then the tab's first section, then the very first. On another page: the
 *  section of that page whose ?view= matches, else the page's section without a view. */
export function pickSection<S extends Pick<NavSection, "category" | "slug" | "href" | "parent">>(sections: S[], pathname: string, tab: string | null, section: string | null, view: string | null = null): S | undefined {
  if (pathname !== SETTINGS_PATH) {
    const pathOf = (s: S) => s.href.split("?")[0] ?? "";
    const onPage = sections.filter((s) => pathOf(s) === pathname);
    if (onPage.length === 0) {
      // A sub-page (for example /admin/settings/pages/new) belongs to the tab of the closest page above it.
      return sections
        .filter((s) => pathOf(s) !== SETTINGS_PATH && pathname.startsWith(`${pathOf(s)}/`))
        .sort((a, b) => pathOf(b).length - pathOf(a).length)[0];
    }
    return onPage.find((s) => viewOf(s.href) === view) ?? onPage.find((s) => viewOf(s.href) === null) ?? onPage[0];
  }
  const inTab = sections.filter((s) => s.category === tab);
  // With no tab asked, open the first section that shows the Settings tabs. Security is a page of its own, so a member
  // whose only General tab is Security (Publisher, Editor) would otherwise leave Settings at once.
  const insideSettings = (s: S) => (s.href.split("?")[0] ?? "").startsWith(SETTINGS_PATH);
  return inTab.find((s) => s.slug === section) ?? inTab.find((s) => s.parent === section) ?? sections.find((s) => s.slug === tab) ?? inTab[0] ?? sections.find(insideSettings) ?? sections[0];
}
