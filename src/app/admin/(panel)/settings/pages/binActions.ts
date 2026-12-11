"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { purgePage, restorePage, trashPage } from "@/lib/builder/store";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

const base = (fd: FormData): string => (fd.get("kind") === "post" ? "/admin/settings/posts" : fd.get("kind") === "section" ? "/admin/settings/sections" : "/admin/settings/pages");
const where = (fd: FormData): string => (fd.get("kind") === "section" ? `section ${String(fd.get("slug") ?? "")}` : `${fd.get("kind") === "post" ? "/blog" : ""}/${String(fd.get("slug") ?? "")}`);

function back(path: string, tab: string, kind: "saved" | "error", text: string): never {
  revalidatePath("/", "layout");
  redirect(`${path}?${tab ? `tab=${tab}&` : ""}${kind}=${encodeURIComponent(text)}`);
}

/** Recycle bin actions (Phase B6), permission pages.publish: move to the bin, restore, delete for good. */
export async function binAction(fd: FormData): Promise<void> {
  const user = await requirePermission("pages.publish");
  const t = await getT();
  const id = Number(fd.get("id"));
  const op = String(fd.get("op") ?? "");
  const path = base(fd);
  if (!Number.isInteger(id) || id <= 0) back(path, "", "error", tr(t, "admin.bin.notFound", "That page was not found."));
  if (op === "trash") {
    if (!(await trashPage(id, user.id))) back(path, "", "error", tr(t, "admin.bin.notFound", "That page was not found."));
    await writeAudit(user.email, "page_trash", where(fd));
    back(path, "", "saved", tr(t, "admin.bin.trashed", "Moved to the recycle bin. It is off the site; restore it from the Recycle bin tab."));
  }
  if (op === "restore") {
    if (!(await restorePage(id, user.id))) back(path, "bin", "error", tr(t, "admin.bin.notFound", "That page was not found."));
    await writeAudit(user.email, "page_restore_bin", where(fd));
    back(path, "", "saved", tr(t, "admin.bin.restored", "Restored, with its versions. If it was published, it is live again."));
  }
  if (op === "purge") {
    if (!(await purgePage(id))) back(path, "bin", "error", tr(t, "admin.bin.notFound", "That page was not found."));
    await writeAudit(user.email, "page_purge", where(fd));
    back(path, "bin", "saved", tr(t, "admin.bin.purged", "Deleted for good."));
  }
  back(path, "", "error", tr(t, "admin.bin.notFound", "That page was not found."));
}
