import { Suspense, type ReactNode } from "react";
import { SettingsTabs } from "@/components/SettingsTabs";
import { tr } from "@/lib/adminT";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { languageOverview } from "@/lib/languageOverview";
import { SETTING_CATEGORIES } from "@/lib/settingsDefs";
import { PARENT_TABS, sectionsFor } from "@/lib/settingsSections";
import { categoryLabel } from "@/lib/settingsText";
import { getT } from "@/lib/t";

/** Settings and the admin pages that live under it share one title and one tab bar. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const user = await requirePermission("admin.view");
  const t = await getT();
  const attention = can(user.role, "settings.edit") ? (await languageOverview()).attention : 0;
  const parentLabel = (slug: string | undefined) => {
    const p = slug ? PARENT_TABS[slug] : undefined;
    return p ? tr(t, p.labelKey, p.label) : undefined;
  };
  const sections = sectionsFor(user.role).map((s) => ({
    category: s.category,
    slug: s.slug,
    href: s.href,
    label: tr(t, s.labelKey, s.label),
    attention: s.slug === "languages" && attention > 0 ? tr(t, "admin.nav.needAttention", "{n} need attention", { n: attention }) : undefined,
    parent: s.parent,
    parentLabel: parentLabel(s.parent),
  }));
  return (
    <div className="stack">
      <h1>{tr(t, "admin.settings.title", "Settings")}</h1>
      <Suspense fallback={null}>
        <SettingsTabs
          sections={sections}
          categories={SETTING_CATEGORIES.map((c) => ({ category: c, label: categoryLabel(t, c) }))}
          tabsLabel={tr(t, "admin.settings.groupsLabel", "Settings groups")}
          sectionsLabel={tr(t, "admin.settings.sectionsLabel", "Setting sections")}
        />
      </Suspense>
      {children}
    </div>
  );
}
