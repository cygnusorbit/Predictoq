import { Fragment } from "react";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { lockFresh, pageStatus, type PageStatus } from "@/lib/builder/pageData";
import { listBin, listPages, purgeOldBin, type PageKind } from "@/lib/builder/store";
import { writeAudit } from "@/lib/audit";
import { binAction } from "./binActions";
import { LANGUAGES } from "@/lib/languages";
import { getSettingValues } from "@/lib/settings";
import { fromDbTime } from "@/lib/time";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

const TABS = ["all", "published", "drafts", "bin"] as const;
type Tab = (typeof TABS)[number];
export type ListKind = Extract<PageKind, "page" | "post" | "section">;
type Props = { kind: ListKind; sp: { tab?: string; saved?: string; error?: string; confirm?: string } };

const inTab = (tab: Tab, status: PageStatus): boolean => tab === "all" || (tab === "drafts" ? status === "draft" : tab === "published" ? status !== "draft" : false);
const utc = (db: string): string => fromDbTime(db).slice(0, 16).replace("T", " ");

/** Settings > Website > Pages and Settings > Website > Blog: the same list for builder pages and blog posts. */
export async function PageList({ kind, sp }: Props) {
  const user = await requirePermission("pages.view");
  const s = await getSettingValues();
  // Pages kept in the bin longer than the setting are removed for good whenever a list is opened.
  const purged = await purgeOldBin(Number(s["pages.binDays"]) || 30).catch(() => []);
  for (const slug of purged) await writeAudit("system", "page_purge", `/${slug}`, "recycle bin time ran out");
  const [t, rows, bin] = await Promise.all([getT(), listPages(kind), listBin(kind)]);
  const canBin = can(user.role, "pages.publish");
  const post = kind === "post";
  const section = kind === "section";
  const base = post ? "/admin/settings/posts" : section ? "/admin/settings/sections" : "/admin/settings/pages";
  // Sections have no address of their own: they show inside pages through the Saved section widget.
  const addressOf = (slug: string) => (post ? `/blog/${slug}` : section ? slug : `/${slug}`);
  const heading = post ? tr(t, "admin.posts.title", "Blog posts") : section ? tr(t, "admin.sections.title", "Saved sections") : tr(t, "admin.pages.title", "Pages");
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "all";
  const canEdit = can(user.role, "pages.edit");
  const lockMinutes = Number(s["pages.lockMinutes"]);
  const langs = LANGUAGES.filter((l) => l.setting === null || s[l.setting] === "1");
  const all = rows.map((r) => ({ ...r, status: pageStatus(r.langs.en.draftHash, r.langs.en.publishedHash) }));
  const shown = all.filter((r) => inTab(tab, r.status));
  const tabLabel: Record<Tab, string> = {
    all: tr(t, "admin.pages.tabAll", "All"),
    published: tr(t, "admin.pages.tabPublished", "Published"),
    drafts: tr(t, "admin.pages.tabDrafts", "Drafts"),
    bin: tr(t, "admin.pages.tabBin", "Recycle bin"),
  };
  return (
    <div className="stack">
      <div className="row">
        <h2 className="grow">{heading}</h2>
        {post ? <a className="btn" href="/blog" target="_blank" rel="noopener">{tr(t, "admin.posts.viewBlog", "View the blog")}</a> : null}
        {canEdit ? (
          <Link href={post ? "/admin/settings/pages/new?kind=post" : section ? "/admin/settings/pages/new?kind=section" : "/admin/settings/pages/new"} className="btn primary">
            {post ? tr(t, "admin.posts.newPost", "New post") : section ? tr(t, "admin.sections.newSection", "New section") : tr(t, "admin.pages.newPage", "New page")}
          </Link>
        ) : null}
      </div>
      {section ? <p className="muted">{tr(t, "admin.sections.help", "A saved section is a group of widgets made once and shown on many pages with the Saved section widget. Publishing a section changes it on every page at once. Sections also work as templates: New page and New post can start from one.")}</p> : null}
      <nav className="tabs" aria-label={heading}>
        {TABS.map((k) => (
          <Link key={k} href={k === "all" ? base : `${base}?tab=${k}`} aria-current={tab === k ? "page" : undefined}>
            {tabLabel[k]} {k === "bin" ? bin.length : all.filter((r) => inTab(k, r.status)).length}
          </Link>
        ))}
      </nav>
      {sp.saved ? <div className="notice good" role="status">{sp.saved}</div> : null}
      {sp.error ? <div className="notice bad" role="alert">{sp.error}</div> : null}
      {tab === "bin" ? (
        <div className="panel stack">
          <p className="muted">{tr(t, "admin.bin.help", "Deleted pages stay here {days} days, then they are removed for good. Restoring brings back every version.", { days: Number(s["pages.binDays"]) || 30 })}</p>
          {bin.length === 0 ? <div className="empty">{tr(t, "admin.bin.empty", "The recycle bin is empty.")}</div> : null}
          {bin.map((b) => (
            <div key={b.id} className="row binrow">
              <span className="grow"><b>{b.title}</b> <span className="muted">{addressOf(b.slug)} · {tr(t, "admin.bin.deletedOn", "deleted {when} UTC", { when: b.deletedAt.slice(0, 16).replace("T", " ") })}</span></span>
              {canBin ? (
                <>
                  <form action={binAction}>
                    <input type="hidden" name="id" value={b.id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="slug" value={b.slug} />
                    <button type="submit" name="op" value="restore" className="btn">{tr(t, "admin.bin.restore", "Restore")}</button>
                  </form>
                  {Number(sp.confirm) === b.id ? (
                    <form action={binAction} className="row">
                      <input type="hidden" name="id" value={b.id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="slug" value={b.slug} />
                      <span className="muted">{tr(t, "admin.bin.sure", "Delete with every version? This cannot be undone.")}</span>
                      <button type="submit" name="op" value="purge" className="btn danger">{tr(t, "admin.bin.purgeNow", "Delete for good")}</button>
                      <Link href={`${base}?tab=bin`} className="btn">{tr(t, "admin.bin.cancel", "Cancel")}</Link>
                    </form>
                  ) : (
                    <Link href={`${base}?tab=bin&confirm=${b.id}`} className="btn danger">{tr(t, "admin.bin.purge", "Delete for good…")}</Link>
                  )}
                </>
              ) : null}
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="panel empty">{post ? tr(t, "admin.posts.empty", "No posts here yet. Write one with New post.") : section ? tr(t, "admin.sections.empty", "No saved sections yet. Make one with New section.") : tr(t, "admin.pages.empty", "No pages here yet. Create one with New page.")}</div>
      ) : (
        <div className="panel" style={{ padding: 0 }}>
          <div className="tablewrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{tr(t, "admin.pages.col.title", "Title")}</th>
                  <th>{tr(t, "admin.pages.col.address", "Address")}</th>
                  <th>{tr(t, "admin.pages.col.status", "Status")}</th>
                  <th>{tr(t, "admin.pages.col.languages", "Languages")}</th>
                  <th>{tr(t, "admin.pages.col.edited", "Last edited (UTC)")}</th>
                  <th>{tr(t, "admin.pages.col.by", "By")}</th>
                  <th aria-label={tr(t, "admin.pages.col.actions", "Actions")} />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const lockedByOther = r.lockedBy !== null && r.lockedBy !== user.id && lockFresh(r.lockedAt ? Date.parse(fromDbTime(r.lockedAt)) : null, Date.now(), lockMinutes);
                  return (
                    <tr key={r.id}>
                      <td>
                        <b>{r.title}</b>{" "}
                        {lockedByOther ? <span className="badge info">{tr(t, "admin.pages.beingEdited", "Being edited by {name}", { name: r.lockedByName ?? "?" })}</span> : null}
                      </td>
                      <td className="muted nowrap">{addressOf(r.slug)}{post && r.category ? <div className="badge">{r.category}</div> : null}</td>
                      <td className="nowrap">
                        {r.status === "published" ? <span className="badge good">● {tr(t, "admin.pages.status.published", "Published")}</span> : null}
                        {r.status === "changed" ? <span className="badge warn">● {tr(t, "admin.pages.status.changed", "Published, changed since")}</span> : null}
                        {r.status === "draft" ? <span className="badge">○ {tr(t, "admin.pages.status.draft", "Draft")}</span> : null}
                      </td>
                      <td className="nowrap">
                        {langs.map((l) => {
                          const st = r.langs[l.code];
                          const has = st.draftHash !== null || st.publishedHash !== null;
                          return (
                            <Fragment key={l.code}>
                              {has ? <span className="badge">{l.code === "en" ? "EN" : l.native}</span> : <span className="badge warn">{tr(t, "admin.pages.langMissing", "{lang} missing", { lang: l.native })}</span>}{" "}
                            </Fragment>
                          );
                        })}
                      </td>
                      <td className="nowrap">{utc(r.updatedAt)}</td>
                      <td>{r.updatedByName}</td>
                      <td className="nowrap">
                        <Link href={`/admin/editor/${r.id}`} className="btn">
                          {lockedByOther || !canEdit ? tr(t, "admin.pages.openReadOnly", "Open read-only") : tr(t, "admin.pages.edit", "Edit")}
                        </Link>{" "}
                        {r.status !== "draft" && !section ? (
                          <a href={addressOf(r.slug)} className="btn" target="_blank" rel="noopener">
                            {tr(t, "admin.pages.view", "View")}
                          </a>
                        ) : null}{" "}
                        {canBin && !lockedByOther ? (
                          <form action={binAction} className="inline">
                            <input type="hidden" name="id" value={r.id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="slug" value={r.slug} />
                            <button type="submit" name="op" value="trash" className="btn" aria-label={tr(t, "admin.bin.trashLabel", "Move \"{title}\" to the recycle bin", { title: r.title })}>{tr(t, "admin.bin.trash", "Delete")}</button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
