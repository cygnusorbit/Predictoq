"use server";

import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { checkSlug, cleanTitle } from "@/lib/builder/slug";
import { createPage, getPage, slugTaken } from "@/lib/builder/store";

function back(error: string, title: string, slug: string, kind: "page" | "post" | "section"): never {
  redirect(`/admin/settings/pages/new?error=${error}&title=${encodeURIComponent(title.slice(0, 200))}&slug=${encodeURIComponent(slug.slice(0, 80))}${kind !== "page" ? `&kind=${kind}` : ""}`);
}

/** Creates a page (permission pages.edit) and opens it in the editor. Every check here is the server's own, whatever the form showed. */
export async function createPageAction(fd: FormData): Promise<void> {
  const user = await requirePermission("pages.edit");
  // Only pages and blog posts are made here; the header and footer areas come from Settings > Website > Menus.
  const kind = fd.get("kind") === "post" ? "post" : fd.get("kind") === "section" ? "section" : "page";
  const rawTitle = String(fd.get("title") ?? "");
  const rawSlug = String(fd.get("slug") ?? "");
  const title = cleanTitle(rawTitle);
  if (title === null) back("title", rawTitle, rawSlug, kind);
  const slug = checkSlug(rawSlug);
  if (!slug.ok) back(slug.code, rawTitle, rawSlug, kind);
  if (await slugTaken(slug.slug)) back("taken", rawTitle, rawSlug, kind);
  const copyRaw = Number(fd.get("copyFrom") ?? 0);
  const source = Number.isInteger(copyRaw) && copyRaw > 0 ? await getPage(copyRaw) : null;
  const copyFrom = source !== null && (source.kind === kind || source.kind === "section") && source.deletedAt === null ? copyRaw : null;
  let id: number;
  try {
    id = await createPage({ title, slug: slug.slug, actorId: user.id, copyFrom, kind });
  } catch {
    // Two people creating the same address at once: the unique key refuses the second one.
    back("taken", rawTitle, rawSlug, kind);
  }
  await writeAudit(user.email, `${kind}_create`, kind === "post" ? `/blog/${slug.slug}` : kind === "section" ? `section ${slug.slug}` : `/${slug.slug}`, copyFrom !== null ? `"${title}", copy of page ${copyFrom}` : `"${title}"`);
  redirect(`/admin/editor/${id}`);
}
