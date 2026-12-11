"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission, type CurrentUser } from "@/lib/auth/current";
import type { Permission } from "@/lib/auth/roles";
import { checkPageData, LIMITS, pageStatus, publishBlockers, wordingHits, type DataError, type PageData, type PageStatus, allItems } from "@/lib/builder/pageData";
import { getDraft, getPage, getVersion, latestVersion, publishDraft, saveDraft, takeLock, type PageRow, cancelSchedule, pageAddress, scheduleDraft } from "@/lib/builder/store";
import { isLocale } from "@/lib/locale";
import { getSettingValues } from "@/lib/settings";
import { getT, type T } from "@/lib/t";
import { tr } from "@/lib/adminT";

type Fail = { ok: false; error: string };
export type SaveResult = { ok: true; status: PageStatus } | Fail;
export type CheckResult = { ok: true; status: PageStatus; blockers: string[]; wording: string[] } | Fail;
export type DoneResult = { ok: true } | Fail;

const widgetName = (t: T, w: string | undefined): string => (w ? tr(t, `admin.builder.w.${w.toLowerCase()}`, w) : "");

function dataError(t: T, e: DataError): string {
  const w = widgetName(t, e.widget);
  const texts: Record<DataError["code"], string> = {
    format: tr(t, "admin.builder.err.format", "The page could not be read. Reload the editor and try again."),
    unknownWidget: tr(t, "admin.builder.err.unknownWidget", "The page holds a widget this site does not know ({widget}).", { widget: e.widget ?? "?" }),
    tooDeep: tr(t, "admin.builder.err.tooDeep", "Widgets are nested too deeply (at most {n} levels).", { n: LIMITS.depth }),
    tooMany: tr(t, "admin.builder.err.tooMany", "The page has too many widgets (at most {n}).", { n: LIMITS.items }),
    tooLong: tr(t, "admin.builder.err.tooLong", "A text is too long in {widget}.", { widget: w || "?" }),
    badValue: tr(t, "admin.builder.err.badValue", "A setting has a value the site does not accept in {widget}.", { widget: w || "?" }),
    badImage: tr(t, "admin.builder.err.badImage", "An image address must start with https:// or with /."),
    badLink: tr(t, "admin.builder.err.badLink", "A button link must start with https://, / or #."),
    badVideo: tr(t, "admin.builder.err.badVideo", "A video must be a YouTube or Vimeo link."),
    tooBig: tr(t, "admin.builder.err.tooBig", "The page is too large to save. Split it into two pages."),
  };
  return texts[e.code];
}

/** Permission, page and editing lock, checked on every call. Taking the lock also renews it. */
async function access(pageId: number, permission: Permission, t: T): Promise<{ user: CurrentUser; page: PageRow } | Fail> {
  const user = await requirePermission(permission);
  const page = Number.isInteger(pageId) && pageId > 0 ? await getPage(pageId) : null;
  if (!page) return { ok: false, error: tr(t, "admin.builder.err.noPage", "This page no longer exists.") };
  const lock = await takeLock(pageId, user.id, Number((await getSettingValues())["pages.lockMinutes"]));
  if (!lock.mine) return { ok: false, error: tr(t, "admin.builder.err.locked", "{name} is editing this page now. Your changes were not saved.", { name: lock.holderName ?? "?" }) };
  return { user, page };
}

function parse(json: string): unknown {
  if (json.length > LIMITS.json * 2) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

async function save(pageId: number, lang: string, json: string, permission: Permission, t: T): Promise<{ ok: true; data: PageData; status: PageStatus; user: CurrentUser; page: PageRow } | Fail> {
  if (!isLocale(lang)) return { ok: false, error: tr(t, "admin.builder.err.lang", "Unknown language.") };
  const a = await access(pageId, permission, t);
  if ("ok" in a) return a;
  const checked = checkPageData(parse(json));
  if (!checked.ok) return { ok: false, error: dataError(t, checked.error) };
  // A saved section shows inside pages, so it may not hold another saved section (no loops, no hidden depth).
  if (a.page.kind === "section" && allItems(checked.data.content).some((it) => it.type === "SavedSection")) {
    return { ok: false, error: tr(t, "admin.builder.err.sectionInSection", "A saved section cannot hold another saved section. Remove it first.") };
  }
  const hash = await saveDraft(pageId, lang, checked.json, a.user.id);
  const live = await latestVersion(pageId, lang);
  await writeAudit(a.user.email, "page_save", `/${a.page.slug}`, lang);
  return { ok: true, data: checked.data, status: pageStatus(hash, live?.hash ?? null), user: a.user, page: a.page };
}

/** Save draft (permission pages.edit). */
export async function saveDraftAction(pageId: number, lang: string, json: string): Promise<SaveResult> {
  const t = await getT();
  const r = await save(pageId, lang, json, "pages.edit", t);
  return r.ok ? { ok: true, status: r.status } : r;
}

/** Saves, then lists what stops publishing and the project-banned words (permission pages.publish). */
export async function checkPublishAction(pageId: number, lang: string, json: string): Promise<CheckResult> {
  const t = await getT();
  const r = await save(pageId, lang, json, "pages.publish", t);
  if (!r.ok) return r;
  const blockers = publishBlockers(r.data).map((b) =>
    tr(
      t,
      `admin.builder.block.${b.code}`,
      { emptyImage: "An Image has no address.", missingAlt: "An Image has no description for screen readers.", emptyButton: "A Button has no text.", emptyLink: "A Button has no link.", emptyVideo: "A Video has no YouTube or Vimeo link.", emptySection: "A Saved section has no section chosen." }[b.code],
    ),
  );
  const wording = wordingHits(r.data).map((h) => tr(t, "admin.builder.wording", "\"{word}\" in {widget}", { word: h.word, widget: widgetName(t, h.widget) }));
  return { ok: true, status: r.status, blockers, wording };
}

/** Publishes the saved draft as a new version. The checks run again here, whatever the dialog showed. */
export async function publishAction(pageId: number, lang: string, acceptWording: boolean): Promise<DoneResult> {
  const t = await getT();
  if (!isLocale(lang)) return { ok: false, error: tr(t, "admin.builder.err.lang", "Unknown language.") };
  const a = await access(pageId, "pages.publish", t);
  if ("ok" in a) return a;
  const draft = await getDraft(pageId, lang);
  const checked = draft ? checkPageData(parse(draft.json)) : null;
  if (!checked || !checked.ok) return { ok: false, error: checked ? dataError(t, checked.error) : tr(t, "admin.builder.err.noDraft", "Save the page first.") };
  if (publishBlockers(checked.data).length > 0) return { ok: false, error: tr(t, "admin.builder.err.blocked", "Fix the items listed before publishing.") };
  const words = wordingHits(checked.data);
  if (words.length > 0 && !acceptWording) return { ok: false, error: tr(t, "admin.builder.err.wording", "Confirm the wording, or change it, before publishing.") };
  const keep = Number((await getSettingValues())["pages.keepVersions"]);
  const id = await publishDraft(pageId, lang, a.user.id, keep);
  if (id === null) return { ok: false, error: tr(t, "admin.builder.err.noDraft", "Save the page first.") };
  await writeAudit(a.user.email, "page_publish", `/${a.page.slug}`, words.length > 0 ? `${lang}, version ${id}, wording confirmed: ${words.map((w) => w.word).join(", ")}` : `${lang}, version ${id}`);
  revalidatePath(`/${a.page.slug}`);
  return { ok: true };
}

/** Longest time ahead a page can be scheduled. */
const SCHEDULE_MAX_DAYS = 366;

/**
 * Schedules the saved draft to go live at a later time (Phase B7, permission pages.publish). The same checks as
 * Publish run now, and again when the time comes (src/lib/builder/scheduler.ts).
 */
export async function scheduleAction(pageId: number, lang: string, atIso: string, acceptWording: boolean): Promise<DoneResult> {
  const t = await getT();
  if (!isLocale(lang)) return { ok: false, error: tr(t, "admin.builder.err.lang", "Unknown language.") };
  const a = await access(pageId, "pages.publish", t);
  if ("ok" in a) return a;
  const at = Date.parse(atIso);
  const now = Date.now();
  if (!Number.isFinite(at) || at < now + 60_000) return { ok: false, error: tr(t, "admin.builder.err.scheduleSoon", "Choose a time at least one minute from now.") };
  if (at > now + SCHEDULE_MAX_DAYS * 86_400_000) return { ok: false, error: tr(t, "admin.builder.err.scheduleFar", "Choose a time within the next year.") };
  const draft = await getDraft(pageId, lang);
  const checked = draft ? checkPageData(parse(draft.json)) : null;
  if (!checked || !checked.ok) return { ok: false, error: checked ? dataError(t, checked.error) : tr(t, "admin.builder.err.noDraft", "Save the page first.") };
  if (publishBlockers(checked.data).length > 0) return { ok: false, error: tr(t, "admin.builder.err.blocked", "Fix the items listed before publishing.") };
  const words = wordingHits(checked.data);
  if (words.length > 0 && !acceptWording) return { ok: false, error: tr(t, "admin.builder.err.wording", "Confirm the wording, or change it, before publishing.") };
  const when = new Date(at).toISOString();
  if (!(await scheduleDraft(pageId, lang, when, a.user.id, words.length > 0))) return { ok: false, error: tr(t, "admin.builder.err.noDraft", "Save the page first.") };
  await writeAudit(a.user.email, "page_schedule", await pageAddress(pageId), `${lang}, at ${when.slice(0, 16).replace("T", " ")} UTC`);
  return { ok: true };
}

export async function cancelScheduleAction(pageId: number, lang: string): Promise<DoneResult> {
  const t = await getT();
  if (!isLocale(lang)) return { ok: false, error: tr(t, "admin.builder.err.lang", "Unknown language.") };
  const a = await access(pageId, "pages.publish", t);
  if ("ok" in a) return a;
  await cancelSchedule(pageId, lang);
  await writeAudit(a.user.email, "page_schedule_cancel", await pageAddress(pageId), lang);
  return { ok: true };
}

/** Makes an earlier version the working draft again (nothing is lost: the current draft was saved or published before). */
export async function restoreVersionAction(pageId: number, versionId: number): Promise<DoneResult> {
  const t = await getT();
  const a = await access(pageId, "pages.edit", t);
  if ("ok" in a) return a;
  const v = Number.isInteger(versionId) ? await getVersion(pageId, versionId) : null;
  if (!v) return { ok: false, error: tr(t, "admin.builder.err.noVersion", "That version no longer exists.") };
  await saveDraft(pageId, v.lang, v.json, a.user.id);
  await writeAudit(a.user.email, "page_restore", `/${a.page.slug}`, `${v.lang}, version ${versionId}`);
  return { ok: true };
}

/** Keeps the editing lock while the editor stays open. */
export async function keepLockAction(pageId: number): Promise<DoneResult> {
  const t = await getT();
  const a = await access(pageId, "pages.edit", t);
  return "ok" in a ? a : { ok: true };
}
