import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, isNull, lt, lte, ne, or } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { pageDrafts, pages, pageVersions, users } from "@/lib/db/schema";
import { CATEGORY_MAX, emptyPage, EXCERPT_MAX } from "@/lib/builder/pageData";
import { LOCALES, type Locale } from "@/lib/locale";
import { fromDbTime, toDbTime } from "@/lib/time";

/** Builder pages in the database: pages, one working draft per language, and published versions. */

export const hashOf = (json: string): string => createHash("sha256").update(json).digest("hex");
const nowDb = (): string => toDbTime(new Date().toISOString());
const EMPTY_JSON = JSON.stringify(emptyPage());

export type PageRow = typeof pages.$inferSelect;
export type LangState = { draftHash: string | null; publishedHash: string | null };
export type PageListItem = PageRow & { updatedByName: string; lockedByName: string | null; langs: Record<Locale, LangState> };

async function namesOf(ids: (number | null)[]): Promise<Map<number, string>> {
  const wanted = [...new Set(ids.filter((id): id is number => id !== null))];
  if (wanted.length === 0) return new Map();
  const rows = await getDb().select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, wanted));
  return new Map(rows.map((r) => [r.id, r.name || r.email || `member:${r.id}`]));
}

export type PageKind = "page" | "header" | "footer" | "post" | "section";

/** Pages of one kind (Settings > Website > Pages lists "page"; the blog lists "post"). */
export async function listPages(kind: PageKind = "page"): Promise<PageListItem[]> {
  const db = getDb();
  const rows = await db.select().from(pages).where(and(isNull(pages.deletedAt), eq(pages.kind, kind))).orderBy(desc(pages.updatedAt));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [drafts, versions, names] = await Promise.all([
    db.select({ pageId: pageDrafts.pageId, lang: pageDrafts.lang, hash: pageDrafts.hash }).from(pageDrafts).where(inArray(pageDrafts.pageId, ids)),
    db.select({ pageId: pageVersions.pageId, lang: pageVersions.lang, hash: pageVersions.hash }).from(pageVersions).where(inArray(pageVersions.pageId, ids)).orderBy(desc(pageVersions.id)),
    namesOf(rows.flatMap((r) => [r.updatedBy, r.lockedBy])),
  ]);
  return rows.map((r) => {
    const langs = Object.fromEntries(
      LOCALES.map((lang) => [
        lang,
        {
          draftHash: drafts.find((d) => d.pageId === r.id && d.lang === lang)?.hash ?? null,
          // Versions are sorted newest first, so the first match is the live one.
          publishedHash: versions.find((v) => v.pageId === r.id && v.lang === lang)?.hash ?? null,
        },
      ]),
    ) as Record<Locale, LangState>;
    return { ...r, updatedByName: names.get(r.updatedBy) ?? "", lockedByName: r.lockedBy !== null ? (names.get(r.lockedBy) ?? null) : null, langs };
  });
}

export async function slugTaken(slug: string): Promise<boolean> {
  const [row] = await getDb().select({ id: pages.id }).from(pages).where(eq(pages.slug, slug)).limit(1);
  return row !== undefined;
}

/** Creates a page with an empty English draft, or with copies of another page's drafts. Returns the new id. */
export async function createPage(input: { title: string; slug: string; actorId: number; copyFrom: number | null; kind?: PageKind }): Promise<number> {
  const db = getDb();
  const now = nowDb();
  const [res] = await db.insert(pages).values({ slug: input.slug, title: input.title, kind: input.kind ?? "page", createdBy: input.actorId, createdAt: now, updatedAt: now, updatedBy: input.actorId });
  const id = res.insertId;
  const source = input.copyFrom !== null ? await db.select().from(pageDrafts).where(eq(pageDrafts.pageId, input.copyFrom)) : [];
  const drafts = source.length > 0 ? source.map((d) => ({ lang: d.lang, data: d.data, hash: d.hash })) : [{ lang: "en", data: EMPTY_JSON, hash: hashOf(EMPTY_JSON) }];
  await db.insert(pageDrafts).values(drafts.map((d) => ({ pageId: id, lang: d.lang, data: d.data, hash: d.hash, updatedAt: now, updatedBy: input.actorId })));
  return id;
}

export async function getPage(id: number): Promise<PageRow | null> {
  const [row] = await getDb().select().from(pages).where(and(eq(pages.id, id), isNull(pages.deletedAt))).limit(1);
  return row ?? null;
}

export async function getDraft(pageId: number, lang: string): Promise<{ json: string; hash: string } | null> {
  const [row] = await getDb().select({ json: pageDrafts.data, hash: pageDrafts.hash }).from(pageDrafts).where(and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.lang, lang))).limit(1);
  return row ?? null;
}

export async function saveDraft(pageId: number, lang: string, json: string, actorId: number): Promise<string> {
  const db = getDb();
  const now = nowDb();
  const hash = hashOf(json);
  await db
    .insert(pageDrafts)
    .values({ pageId, lang, data: json, hash, updatedAt: now, updatedBy: actorId })
    .onDuplicateKeyUpdate({ set: { data: json, hash, updatedAt: now, updatedBy: actorId } });
  // A schedule belongs to the draft it was made for: any other draft cancels it.
  await db
    .update(pageDrafts)
    .set({ publishAt: null, publishBy: null, publishHash: null, publishAccept: 0 })
    .where(and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.lang, lang), isNotNull(pageDrafts.publishAt), ne(pageDrafts.publishHash, hash)));
  await db.update(pages).set({ updatedAt: now, updatedBy: actorId }).where(eq(pages.id, pageId));
  return hash;
}

export async function latestVersion(pageId: number, lang: string): Promise<{ id: number; json: string; hash: string } | null> {
  const [row] = await getDb()
    .select({ id: pageVersions.id, json: pageVersions.data, hash: pageVersions.hash })
    .from(pageVersions)
    .where(and(eq(pageVersions.pageId, pageId), eq(pageVersions.lang, lang)))
    .orderBy(desc(pageVersions.id))
    .limit(1);
  return row ?? null;
}

export type VersionInfo = { id: number; hash: string; publishedAt: string; publishedByName: string };

export async function listVersions(pageId: number, lang: string): Promise<VersionInfo[]> {
  const rows = await getDb()
    .select({ id: pageVersions.id, hash: pageVersions.hash, publishedAt: pageVersions.publishedAt, publishedBy: pageVersions.publishedBy })
    .from(pageVersions)
    .where(and(eq(pageVersions.pageId, pageId), eq(pageVersions.lang, lang)))
    .orderBy(desc(pageVersions.id));
  const names = await namesOf(rows.map((r) => r.publishedBy));
  return rows.map((r) => ({ id: r.id, hash: r.hash, publishedAt: fromDbTime(r.publishedAt), publishedByName: names.get(r.publishedBy) ?? "" }));
}

export async function getVersion(pageId: number, versionId: number): Promise<{ lang: string; json: string } | null> {
  const [row] = await getDb().select({ lang: pageVersions.lang, json: pageVersions.data }).from(pageVersions).where(and(eq(pageVersions.id, versionId), eq(pageVersions.pageId, pageId))).limit(1);
  return row ?? null;
}

/** Category and excerpt for the blog, read from a page's saved data (already checked when it was saved). */
export function listingOf(json: string): { category: string; excerpt: string } {
  try {
    const root = (JSON.parse(json) as { root?: { props?: Record<string, unknown> } }).root?.props ?? {};
    const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    return { category: text(root.category, CATEGORY_MAX), excerpt: text(root.description, EXCERPT_MAX) };
  } catch {
    return { category: "", excerpt: "" };
  }
}

export type PostItem = { slug: string; title: string; category: string; excerpt: string; publishedAt: string; updatedAt: string };

/** Published blog posts, newest first. A post counts once its English version is published. */
export async function listPosts(limit = 200): Promise<PostItem[]> {
  const rows = await getDb()
    .select({ slug: pages.slug, title: pages.title, category: pages.category, excerpt: pages.excerpt, first: pages.firstPublishedAt, updatedAt: pages.updatedAt })
    .from(pages)
    .where(and(eq(pages.kind, "post"), isNull(pages.deletedAt), isNotNull(pages.firstPublishedAt)))
    .orderBy(desc(pages.firstPublishedAt), desc(pages.id))
    .limit(limit);
  return rows.map((r) => ({ slug: r.slug, title: r.title, category: r.category, excerpt: r.excerpt, publishedAt: fromDbTime(r.first ?? r.updatedAt), updatedAt: fromDbTime(r.updatedAt) }));
}

/** Published pages and posts for the sitemap, with their English data (to honour "Show in search engines"). */
export async function listPublishedForSitemap(): Promise<{ kind: PageKind; slug: string; updatedAt: string; json: string }[]> {
  const rows = await getDb()
    .select({ id: pages.id, kind: pages.kind, slug: pages.slug, updatedAt: pages.updatedAt })
    .from(pages)
    .where(and(inArray(pages.kind, ["page", "post"]), isNull(pages.deletedAt), isNotNull(pages.firstPublishedAt)));
  const out: { kind: PageKind; slug: string; updatedAt: string; json: string }[] = [];
  for (const r of rows) {
    const v = await latestVersion(r.id, "en");
    if (v) out.push({ kind: r.kind as PageKind, slug: r.slug, updatedAt: fromDbTime(r.updatedAt), json: v.json });
  }
  return out;
}

/** Publishes the saved draft as a new version, then keeps only the newest `keep` versions of that language. */
export async function publishDraft(pageId: number, lang: string, actorId: number, keep: number): Promise<number | null> {
  const db = getDb();
  const draft = await getDraft(pageId, lang);
  if (!draft) return null;
  const now = nowDb();
  const [res] = await db.insert(pageVersions).values({ pageId, lang, data: draft.json, hash: draft.hash, publishedAt: now, publishedBy: actorId });
  const old = await db
    .select({ id: pageVersions.id })
    .from(pageVersions)
    .where(and(eq(pageVersions.pageId, pageId), eq(pageVersions.lang, lang)))
    .orderBy(desc(pageVersions.id))
    .offset(keep)
    .limit(10_000);
  if (old.length > 0) await db.delete(pageVersions).where(inArray(pageVersions.id, old.map((o) => o.id)));
  // The English version feeds the blog list and the feed: category, excerpt, and the first publish date.
  const listing = lang === "en" ? listingOf(draft.json) : null;
  const [row] = await db.select({ first: pages.firstPublishedAt }).from(pages).where(eq(pages.id, pageId)).limit(1);
  await db
    .update(pages)
    // A page counts as published (blog list, feed, sitemap) once its English version is: the English version is
    // also what every other language falls back to.
    .set({ updatedAt: now, updatedBy: actorId, ...(listing ?? {}), ...(listing && row && row.first === null ? { firstPublishedAt: now } : {}) })
    .where(eq(pages.id, pageId));
  return res.insertId;
}

/**
 * One editor at a time: takes the page's lock when it is free, already ours, or stale (not renewed for `minutes`).
 * The UPDATE is atomic, so two people opening the page together cannot both get it. Returns who holds it now.
 */
export async function takeLock(pageId: number, userId: number, minutes: number): Promise<{ mine: boolean; holderName: string | null }> {
  const db = getDb();
  const cutoff = toDbTime(new Date(Date.now() - minutes * 60 * 1000).toISOString());
  await db
    .update(pages)
    .set({ lockedBy: userId, lockedAt: nowDb() })
    .where(and(eq(pages.id, pageId), isNull(pages.deletedAt), or(isNull(pages.lockedBy), eq(pages.lockedBy, userId), lt(pages.lockedAt, cutoff))));
  const [row] = await db.select({ lockedBy: pages.lockedBy }).from(pages).where(eq(pages.id, pageId)).limit(1);
  if (!row || row.lockedBy === null) return { mine: false, holderName: null };
  if (row.lockedBy === userId) return { mine: true, holderName: null };
  return { mine: false, holderName: (await namesOf([row.lockedBy])).get(row.lockedBy) ?? null };
}

export async function releaseLock(pageId: number, userId: number): Promise<void> {
  await getDb().update(pages).set({ lockedBy: null, lockedAt: null }).where(and(eq(pages.id, pageId), eq(pages.lockedBy, userId)));
}

/** The live page for an address: the latest version in the visitor's language, else the English one. */
export async function publishedBySlug(slug: string, lang: Locale, kind: PageKind = "page"): Promise<{ page: PageRow; json: string; lang: Locale } | null> {
  const [page] = await getDb().select().from(pages).where(and(eq(pages.slug, slug), eq(pages.kind, kind), isNull(pages.deletedAt))).limit(1);
  if (!page) return null;
  const own = await latestVersion(page.id, lang);
  if (own) return { page, json: own.json, lang };
  const english = lang !== "en" ? await latestVersion(page.id, "en") : null;
  return english ? { page, json: english.json, lang: "en" } : null;
}

/** The working draft for a preview, with the same language fallback. */
export async function draftBySlug(slug: string, lang: Locale, kind: PageKind = "page"): Promise<{ page: PageRow; json: string; lang: Locale } | null> {
  const [page] = await getDb().select().from(pages).where(and(eq(pages.slug, slug), eq(pages.kind, kind), isNull(pages.deletedAt))).limit(1);
  if (!page) return null;
  const own = await getDraft(page.id, lang);
  if (own) return { page, json: own.json, lang };
  const english = lang !== "en" ? await getDraft(page.id, "en") : null;
  return english ? { page, json: english.json, lang: "en" } : null;
}

/** The site-wide header and footer areas are builder pages with these fixed, reserved addresses. */
export const AREA_SLUGS = { header: "site-header", footer: "site-footer" } as const;
export type Area = keyof typeof AREA_SLUGS;

/** Opens (or first creates) the page that holds a site area. */
export async function ensureAreaPage(area: Area, title: string, actorId: number): Promise<number> {
  const [row] = await getDb().select({ id: pages.id }).from(pages).where(and(eq(pages.slug, AREA_SLUGS[area]), isNull(pages.deletedAt))).limit(1);
  return row ? row.id : createPage({ title, slug: AREA_SLUGS[area], actorId, copyFrom: null, kind: area });
}

/** Published areas for a language (English fallback), or null when nothing is published yet. */
export async function publishedArea(area: Area, lang: Locale): Promise<string | null> {
  try {
    return (await publishedBySlug(AREA_SLUGS[area], lang, area))?.json ?? null;
  } catch {
    // The site must never fail because an optional area cannot be read (for example before the migration ran).
    return null;
  }
}

// ---- Recycle bin (Phase B6) ----

export type BinItem = { id: number; title: string; slug: string; kind: PageKind; deletedAt: string };

/** Moves a page or post to the recycle bin: it disappears from the site at once and can be restored. */
export async function trashPage(pageId: number, actorId: number): Promise<boolean> {
  const now = nowDb();
  const [res] = await getDb()
    .update(pages)
    .set({ deletedAt: now, updatedAt: now, updatedBy: actorId, lockedBy: null, lockedAt: null })
    .where(and(eq(pages.id, pageId), isNull(pages.deletedAt), inArray(pages.kind, ["page", "post", "section"])));
  return res.affectedRows > 0;
}

export async function restorePage(pageId: number, actorId: number): Promise<boolean> {
  const [res] = await getDb().update(pages).set({ deletedAt: null, updatedAt: nowDb(), updatedBy: actorId }).where(and(eq(pages.id, pageId), isNotNull(pages.deletedAt)));
  return res.affectedRows > 0;
}

/** Removes a page in the bin for good, with its drafts and versions. Pages outside the bin are never touched. */
export async function purgePage(pageId: number): Promise<boolean> {
  const db = getDb();
  const [row] = await db.select({ id: pages.id }).from(pages).where(and(eq(pages.id, pageId), isNotNull(pages.deletedAt))).limit(1);
  if (!row) return false;
  await db.delete(pageDrafts).where(eq(pageDrafts.pageId, pageId));
  await db.delete(pageVersions).where(eq(pageVersions.pageId, pageId));
  await db.delete(pages).where(eq(pages.id, pageId));
  return true;
}

export async function listBin(kind: PageKind): Promise<BinItem[]> {
  const rows = await getDb()
    .select({ id: pages.id, title: pages.title, slug: pages.slug, kind: pages.kind, deletedAt: pages.deletedAt })
    .from(pages)
    .where(and(eq(pages.kind, kind), isNotNull(pages.deletedAt)))
    .orderBy(desc(pages.deletedAt));
  return rows.map((r) => ({ ...r, kind: r.kind as PageKind, deletedAt: fromDbTime(r.deletedAt ?? "") }));
}

/** Empties pages that have been in the bin longer than `days`. Returns their addresses for the audit log. */
export async function purgeOldBin(days: number): Promise<string[]> {
  const cutoff = toDbTime(new Date(Date.now() - days * 86_400_000).toISOString());
  const old = await getDb().select({ id: pages.id, slug: pages.slug }).from(pages).where(and(isNotNull(pages.deletedAt), lt(pages.deletedAt, cutoff)));
  for (const o of old) await purgePage(o.id);
  return old.map((o) => o.slug);
}

/** Saved sections for the editor's Saved section widget: address and title, newest first. */
export async function listSections(): Promise<{ slug: string; title: string }[]> {
  return getDb().select({ slug: pages.slug, title: pages.title }).from(pages).where(and(eq(pages.kind, "section"), isNull(pages.deletedAt))).orderBy(desc(pages.updatedAt));
}

// ---- Scheduled publishing (Phase B7) ----

export type Schedule = { at: string; byName: string } | null;

/** Schedules the saved draft (as it is now) to go live at `atIso`. */
export async function scheduleDraft(pageId: number, lang: string, atIso: string, actorId: number, acceptWording: boolean): Promise<boolean> {
  const draft = await getDraft(pageId, lang);
  if (!draft) return false;
  await getDb()
    .update(pageDrafts)
    .set({ publishAt: toDbTime(atIso), publishBy: actorId, publishHash: draft.hash, publishAccept: acceptWording ? 1 : 0 })
    .where(and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.lang, lang)));
  return true;
}

export async function cancelSchedule(pageId: number, lang: string): Promise<void> {
  await getDb().update(pageDrafts).set({ publishAt: null, publishBy: null, publishHash: null, publishAccept: 0 }).where(and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.lang, lang)));
}

export async function getSchedule(pageId: number, lang: string): Promise<Schedule> {
  const [row] = await getDb().select({ at: pageDrafts.publishAt, by: pageDrafts.publishBy }).from(pageDrafts).where(and(eq(pageDrafts.pageId, pageId), eq(pageDrafts.lang, lang))).limit(1);
  if (!row || row.at === null) return null;
  return { at: fromDbTime(row.at), byName: row.by !== null ? ((await namesOf([row.by])).get(row.by) ?? "") : "" };
}

/** Drafts whose time has come, oldest first, for the runner. */
export async function dueDrafts(nowIso: string): Promise<{ id: number; pageId: number; lang: string; by: number; hash: string; accept: boolean }[]> {
  const rows = await getDb()
    .select({ id: pageDrafts.id, pageId: pageDrafts.pageId, lang: pageDrafts.lang, by: pageDrafts.publishBy, hash: pageDrafts.publishHash, accept: pageDrafts.publishAccept })
    .from(pageDrafts)
    .where(and(isNotNull(pageDrafts.publishAt), lte(pageDrafts.publishAt, toDbTime(nowIso))))
    .orderBy(pageDrafts.publishAt)
    .limit(50);
  return rows.map((r) => ({ id: r.id, pageId: r.pageId, lang: r.lang, by: r.by ?? 0, hash: r.hash ?? "", accept: r.accept === 1 }));
}

/** Takes a due draft for one runner only: clears its schedule and returns true when this call cleared it. */
export async function claimDue(draftId: number): Promise<boolean> {
  const [res] = await getDb().update(pageDrafts).set({ publishAt: null }).where(and(eq(pageDrafts.id, draftId), isNotNull(pageDrafts.publishAt)));
  return res.affectedRows > 0;
}

/** Address of a page for messages and the audit log. */
export async function pageAddress(pageId: number): Promise<string> {
  const [row] = await getDb().select({ slug: pages.slug, kind: pages.kind }).from(pages).where(eq(pages.id, pageId)).limit(1);
  if (!row) return `page ${pageId}`;
  return row.kind === "post" ? `/blog/${row.slug}` : row.kind === "page" ? `/${row.slug}` : `${row.kind} ${row.slug}`;
}

/** Languages with a published version, for the language links (hreflang) of a page. */
export async function publishedLangs(pageId: number): Promise<string[]> {
  const rows = await getDb().selectDistinct({ lang: pageVersions.lang }).from(pageVersions).where(eq(pageVersions.pageId, pageId));
  return rows.map((r) => r.lang);
}
