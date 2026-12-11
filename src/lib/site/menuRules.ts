import { safeHref } from "@/lib/builder/pageData";
import { isShowTo, visibleTo, type ShowTo, type Viewer } from "@/lib/site/showTo";

/** Menus edited in Settings > Website > Menus. Pure, tested. */

export const MENU_LOCATIONS = ["main", "footer"] as const;
export type MenuLocation = (typeof MENU_LOCATIONS)[number];
export const MENU_ICONS = ["home", "chart", "book", "ticket", "grid", "none"] as const;
export type MenuIcon = (typeof MENU_ICONS)[number];
/** Items per menu: the phone tab bar holds the first four main items. */
export const MENU_MAX = 12;
export const LABEL_MAX = 60;

export type MenuRow = { id: number; location: string; position: number; labelEn: string; labelTh: string; href: string; icon: string; showTo: string };
export type MenuInput = { labelEn: string; labelTh: string; href: string; icon: MenuIcon; showTo: ShowTo };
export type NavItem = { href: string; label: string; icon: MenuIcon };

export const isMenuLocation = (v: unknown): v is MenuLocation => typeof v === "string" && (MENU_LOCATIONS as readonly string[]).includes(v);
const isIcon = (v: unknown): v is MenuIcon => typeof v === "string" && (MENU_ICONS as readonly string[]).includes(v);

/** Checks a menu item from the admin form. */
export function checkMenuInput(raw: { labelEn: unknown; labelTh: unknown; href: unknown; icon: unknown; showTo: unknown }): { ok: true; value: MenuInput } | { ok: false; code: "label" | "href" | "icon" | "showTo" } {
  const labelEn = typeof raw.labelEn === "string" ? raw.labelEn.trim().replace(/\s+/g, " ") : "";
  const labelTh = typeof raw.labelTh === "string" ? raw.labelTh.trim().replace(/\s+/g, " ") : "";
  if (labelEn === "" || labelEn.length > LABEL_MAX || labelTh.length > LABEL_MAX) return { ok: false, code: "label" };
  const href = safeHref(raw.href);
  if (href === null || href.length > 300) return { ok: false, code: "href" };
  if (!isIcon(raw.icon)) return { ok: false, code: "icon" };
  if (!isShowTo(raw.showTo)) return { ok: false, code: "showTo" };
  return { ok: true, value: { labelEn, labelTh, href, icon: raw.icon, showTo: raw.showTo } };
}

/** Lottery links follow the lottery module switch: hidden from visitors while the module is off. */
export const isLotteryLink = (href: string): boolean => href === "/lottery" || href.startsWith("/lottery/") || href.startsWith("/lottery?");

/** The items one viewer sees, in order, with the label in their language (Thai falls back to English). */
export function menuForViewer(rows: MenuRow[], viewer: Viewer, opts: { lottery: boolean; lang: string }): NavItem[] {
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .filter((r) => visibleTo(r.showTo, viewer) && (opts.lottery || !isLotteryLink(r.href)))
    .map((r) => ({ href: r.href, label: opts.lang === "th" && r.labelTh ? r.labelTh : r.labelEn, icon: isIcon(r.icon) ? r.icon : "none" }));
}
