import { requirePermission } from "@/lib/auth/current";
import { listPages } from "@/lib/builder/store";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { NewPageForm } from "./NewPageForm";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ error?: string; title?: string; slug?: string; kind?: string }> };

export default async function NewPage({ searchParams }: Props) {
  await requirePermission("pages.edit");
  const [t, sp] = await Promise.all([getT(), searchParams]);
  const kind = sp.kind === "post" ? "post" : sp.kind === "section" ? "section" : "page";
  // Start from: a page of the same kind, or any saved section (sections work as templates).
  const pages = kind === "section" ? await listPages("section") : [...(await listPages(kind)), ...(await listPages("section"))];
  const text = {
    title: tr(t, "admin.pages.new.title", "Title"),
    address: tr(t, "admin.pages.new.address", "Address"),
    addressHelp: sp.kind === "section" ? tr(t, "admin.sections.new.addressHelp", "Small letters, digits and dashes. A short name for the section; it has no page of its own.") : sp.kind === "post" ? tr(t, "admin.posts.new.addressHelp", "Small letters, digits and dashes. The post opens at /blog/ and this address.") : tr(t, "admin.pages.new.addressHelp", "Small letters, digits and dashes. The page opens at this address on the site."),
    startFrom: tr(t, "admin.pages.new.startFrom", "Start from"),
    blank: tr(t, "admin.pages.new.blank", "Blank page"),
    copyOf: tr(t, "admin.pages.new.copyOf", "Copy of \"{title}\""),
    create: tr(t, "admin.pages.new.create", "Create and open the editor"),
    cancel: tr(t, "admin.pages.new.cancel", "Cancel"),
    empty: tr(t, "admin.pages.new.error.empty", "Type an address."),
    format: tr(t, "admin.pages.new.error.format", "Use small letters, digits and single dashes, like how-it-works."),
    tooLong: tr(t, "admin.pages.new.error.tooLong", "At most 80 characters."),
    reserved: tr(t, "admin.pages.new.error.reserved", "\"/{slug}\" is already a page of the app. Choose another address."),
    titleError: tr(t, "admin.pages.new.error.title", "Type a title of at most 200 characters."),
  };
  const serverErrors: Record<string, string> = {
    title: text.titleError,
    empty: text.empty,
    format: text.format,
    tooLong: text.tooLong,
    reserved: text.reserved.replace("{slug}", sp.slug ?? ""),
    taken: tr(t, "admin.pages.new.error.taken", "Another page, post or section already uses \"{slug}\" (it may be in a recycle bin).", { slug: sp.slug ?? "" }),
  };
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <h2>{kind === "post" ? tr(t, "admin.posts.new.heading", "New blog post") : kind === "section" ? tr(t, "admin.sections.new.heading", "New saved section") : tr(t, "admin.pages.new.heading", "New page")}</h2>
      <NewPageForm
        initialTitle={sp.title ?? ""}
        initialSlug={sp.slug ?? ""}
        serverError={sp.error ? (serverErrors[sp.error] ?? null) : null}
        copyOptions={pages.map((p) => ({ id: p.id, title: p.title }))}
        text={text}
        kind={kind}
      />
    </div>
  );
}
