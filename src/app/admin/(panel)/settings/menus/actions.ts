"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { ensureAreaPage, type Area } from "@/lib/builder/store";
import { addMenuItem, countMenu, deleteMenuItem, moveMenuItem, seedMenu, updateMenuItem } from "@/lib/site/menus";
import { checkMenuInput, isMenuLocation, MENU_MAX, type MenuInput } from "@/lib/site/menuRules";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

function back(kind: "saved" | "error", text: string): never {
  revalidatePath("/", "layout");
  redirect(`/admin/settings/menus?${kind}=${encodeURIComponent(text)}`);
}

const f = (fd: FormData, k: string): string => String(fd.get(k) ?? "");

/** One action for every row button (Save, Up, Down, Delete) and the Add form. Permission menus.edit. */
export async function menuItemAction(fd: FormData): Promise<void> {
  const user = await requirePermission("menus.edit");
  const t = await getT();
  const op = f(fd, "op");
  const id = Number(f(fd, "id"));
  if (op === "up" || op === "down") {
    await moveMenuItem(id, op, user.id);
    await writeAudit(user.email, "menu_move", String(id), op);
    back("saved", tr(t, "admin.menus.saved", "Menu saved."));
  }
  if (op === "delete") {
    const gone = await deleteMenuItem(id);
    if (gone) await writeAudit(user.email, "menu_delete", gone.location, `${gone.labelEn} -> ${gone.href}`);
    back("saved", tr(t, "admin.menus.deleted", "Menu item removed."));
  }
  const checked = checkMenuInput({ labelEn: f(fd, "labelEn"), labelTh: f(fd, "labelTh"), href: f(fd, "href"), icon: f(fd, "icon") || "none", showTo: f(fd, "showTo") });
  if (!checked.ok) {
    back("error", {
      label: tr(t, "admin.menus.err.label", "Type a label of at most 60 characters."),
      href: tr(t, "admin.menus.err.href", "The link must be a path on this site (/markets), #anchor or an https:// address."),
      icon: tr(t, "admin.menus.err.icon", "Choose an icon from the list."),
      showTo: tr(t, "admin.menus.err.showTo", "Choose who sees the item."),
    }[checked.code]);
  }
  const value: MenuInput = checked.value;
  if (op === "save") {
    await updateMenuItem(id, value, user.id);
    await writeAudit(user.email, "menu_update", String(id), `${value.labelEn} -> ${value.href} (${value.showTo})`);
    back("saved", tr(t, "admin.menus.saved", "Menu saved."));
  }
  const location = f(fd, "location");
  if (op === "add" && isMenuLocation(location)) {
    if ((await countMenu(location)) >= MENU_MAX) back("error", tr(t, "admin.menus.err.full", "A menu holds at most {n} items.", { n: MENU_MAX }));
    await addMenuItem(location, value, user.id);
    await writeAudit(user.email, "menu_add", location, `${value.labelEn} -> ${value.href} (${value.showTo})`);
    back("saved", tr(t, "admin.menus.added", "Menu item added."));
  }
  back("error", tr(t, "admin.menus.err.unknown", "Unknown request."));
}

/** Copies the built-in main menu into Settings > Website > Menus so it can be edited. */
export async function seedMainAction(): Promise<void> {
  const user = await requirePermission("menus.edit");
  const t = await getT();
  const th = (key: string, en: string) => ({ en: tr(t, key, en), th: "" });
  const items: MenuInput[] = [
    { labelEn: th("app.nav.home", "Home").en, labelTh: "หน้าแรก", href: "/", icon: "home", showTo: "all" },
    { labelEn: th("app.nav.markets", "Markets").en, labelTh: "ตลาด", href: "/markets", icon: "chart", showTo: "all" },
    { labelEn: th("app.nav.library", "Data Library").en, labelTh: "คลังข้อมูล", href: "/library", icon: "book", showTo: "all" },
    { labelEn: th("app.nav.lottery", "Lottery").en, labelTh: "ลอตเตอรี่", href: "/lottery", icon: "ticket", showTo: "all" },
    { labelEn: th("app.nav.dashboard", "My Dashboard").en, labelTh: "", href: "/dashboard", icon: "grid", showTo: "members" },
  ];
  await seedMenu("main", items, user.id);
  await writeAudit(user.email, "menu_seed", "main", "built-in menu copied");
  back("saved", tr(t, "admin.menus.seeded", "The built-in menu was copied. Edit it below."));
}

/** Opens the header or footer area in the page editor (creates it on first use). */
export async function openAreaAction(fd: FormData): Promise<void> {
  const user = await requirePermission("pages.edit");
  const t = await getT();
  const which = f(fd, "area");
  if (which !== "header" && which !== "footer") back("error", tr(t, "admin.menus.err.unknown", "Unknown request."));
  const area: Area = which;
  const title = area === "header" ? tr(t, "admin.menus.headerArea", "Header area") : tr(t, "admin.menus.footerArea", "Footer area");
  const id = await ensureAreaPage(area, title, user.id);
  redirect(`/admin/editor/${id}`);
}
