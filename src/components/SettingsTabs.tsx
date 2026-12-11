"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { SettingCategory } from "@/lib/settingsDefs";
import { pickSection, type NavSection } from "@/lib/settingsNav";

type Props = {
  /** Only the sections this member may open, in tab order. */
  sections: NavSection[];
  categories: { category: SettingCategory; label: string }[];
  tabsLabel: string;
  sectionsLabel: string;
};

/** The two tab rows of Settings: General, Markets, Lottery; then the sections of the open one. */
export function SettingsTabs({ sections, categories, tabsLabel, sectionsLabel }: Props) {
  const pathname = usePathname();
  const params = useSearchParams();
  const active = pickSection(sections, pathname, params.get("tab"), params.get("section"));
  return (
    <>
      <nav className="tabs" aria-label={tabsLabel}>
        {categories.map((c) => {
          const first = sections.find((s) => s.category === c.category);
          return first ? (
            <Link key={c.category} href={first.href} aria-current={active?.category === c.category ? "page" : undefined}>
              {c.label}
            </Link>
          ) : null;
        })}
      </nav>
      <nav className="tabs" aria-label={sectionsLabel}>
        {sections.filter((s) => s.category === active?.category).map((s) => (
          <Link key={s.slug} href={s.href} aria-current={s.slug === active?.slug ? "page" : undefined}>
            {s.label}
            {s.attention ? <span className="attn-dot" role="img" aria-label={s.attention} /> : null}
          </Link>
        ))}
      </nav>
    </>
  );
}
