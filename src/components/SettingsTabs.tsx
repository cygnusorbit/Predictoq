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

/** The tab rows of Settings: General, Markets, Lottery; the sections of the open one; and, for a tab that holds
 *  several sections (Users), a third row with those sections. */
export function SettingsTabs({ sections, categories, tabsLabel, sectionsLabel }: Props) {
  const pathname = usePathname();
  const params = useSearchParams();
  const active = pickSection(sections, pathname, params.get("tab"), params.get("section"), params.get("view"));
  const inTab = sections.filter((s) => s.category === active?.category);
  // One second-row tab per parent: the first of its sections stands for it.
  const rowTwo = inTab.filter((s, i) => !s.parent || inTab.findIndex((x) => x.parent === s.parent) === i);
  const rowThree = active?.parent ? inTab.filter((s) => s.parent === active.parent) : [];
  return (
    <>
      <nav className="tabs" aria-label={tabsLabel}>
        {categories.map((c) => {
          // Prefer a section that shows these tabs; Security is a page of its own.
          const inCategory = sections.filter((s) => s.category === c.category);
          const first = inCategory.find((s) => s.href.startsWith("/admin/settings")) ?? inCategory[0];
          return first ? (
            <Link key={c.category} href={first.href} aria-current={active?.category === c.category ? "page" : undefined}>
              {c.label}
            </Link>
          ) : null;
        })}
      </nav>
      <nav className="tabs" aria-label={sectionsLabel}>
        {rowTwo.map((s) => {
          const open = s.parent ? s.parent === active?.parent : s.slug === active?.slug;
          return (
            <Link key={s.parent ?? s.slug} href={s.href} aria-current={open ? "page" : undefined}>
              {s.parent ? s.parentLabel : s.label}
              {s.attention ? <span className="attn-dot" role="img" aria-label={s.attention} /> : null}
            </Link>
          );
        })}
      </nav>
      {rowThree.length > 0 ? (
        <nav className="tabs" aria-label={active?.parentLabel}>
          {rowThree.map((s) => (
            <Link key={s.slug} href={s.href} aria-current={s.slug === active?.slug ? "page" : undefined}>
              {s.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </>
  );
}
