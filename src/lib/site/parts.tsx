import type { ReactNode } from "react";
import { Render } from "@puckeditor/core/rsc";
import { liveWidget } from "@/lib/builder/live";
import type { Member } from "@/lib/auth/member";
import { checkPageData } from "@/lib/builder/pageData";
import { publishedArea, type Area } from "@/lib/builder/store";
import { englishConfig } from "@/lib/builder/widgets";
import type { Locale } from "@/lib/locale";
import { listMenu } from "@/lib/site/menus";
import { menuForViewer, type NavItem } from "@/lib/site/menuRules";
import type { Viewer } from "@/lib/site/showTo";

/** Who is looking, for Show to rules. */
export const viewerOf = (member: Pick<Member, "kind"> | null): Viewer => (member === null ? "visitor" : member.kind === "team" ? "team" : "member");

/** A published site area (header or footer), rendered on the server for this viewer, or null. */
async function area(which: Area, locale: Locale, viewer: Viewer): Promise<ReactNode> {
  const json = await publishedArea(which, locale);
  if (!json) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  const checked = checkPageData(parsed);
  if (!checked.ok || checked.data.content.length === 0) return null;
  return <Render config={englishConfig()} data={checked.data as never} metadata={{ viewer, live: liveWidget }} />;
}

/** Menus and areas for every public page. The main menu is null while Settings > Website > Menus has no items (built-in menu). */
export async function siteParts(member: Pick<Member, "kind"> | null, locale: Locale, lottery: boolean): Promise<{ mainItems: NavItem[] | null; footerItems: NavItem[]; headerArea: ReactNode; footerArea: ReactNode }> {
  const viewer = viewerOf(member);
  const [mainRows, footerRows, headerArea, footerArea] = await Promise.all([listMenu("main"), listMenu("footer"), area("header", locale, viewer), area("footer", locale, viewer)]);
  return {
    mainItems: mainRows.length > 0 ? menuForViewer(mainRows, viewer, { lottery, lang: locale }) : null,
    footerItems: menuForViewer(footerRows, viewer, { lottery, lang: locale }),
    headerArea,
    footerArea,
  };
}
