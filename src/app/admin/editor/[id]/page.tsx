import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { checkPageData, emptyPage, pageStatus } from "@/lib/builder/pageData";
import { getDraft, getPage, getSchedule, latestVersion, listSections, listVersions, takeLock } from "@/lib/builder/store";
import { makeConfig } from "@/lib/builder/widgets";
import { LANGUAGES } from "@/lib/languages";
import { isLocale, type Locale } from "@/lib/locale";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { BuilderEditor } from "./Editor";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> };

/**
 * Site builder editor, full width without the admin menu. Anyone with pages.view can open it; it is read-only
 * without pages.edit, or while someone else holds the editing lock.
 */
export default async function EditorPage({ params, searchParams }: Props) {
  const user = await requirePermission("pages.view");
  const [{ id }, sp, t, s] = await Promise.all([params, searchParams, getT(), getSettingValues()]);
  const pageId = Number(id);
  const page = Number.isInteger(pageId) && pageId > 0 ? await getPage(pageId) : null;
  if (!page) notFound();

  const langs = LANGUAGES.filter((l) => l.setting === null || s[l.setting] === "1");
  const lang: Locale = sp.lang && isLocale(sp.lang) && langs.some((l) => l.code === sp.lang) ? sp.lang : "en";
  const canEdit = can(user.role, "pages.edit");
  const canPublish = can(user.role, "pages.publish");
  const lock = canEdit ? await takeLock(page.id, user.id, Number(s["pages.lockMinutes"])) : { mine: false, holderName: null };

  const draft = await getDraft(page.id, lang);
  // A language without its own draft starts as a copy of the English one; it is saved only when the editor saves.
  const source = draft ?? (lang !== "en" ? await getDraft(page.id, "en") : null);
  let parsed: unknown = null;
  try {
    parsed = source ? JSON.parse(source.json) : null;
  } catch {
    parsed = null;
  }
  const checked = checkPageData(parsed ?? emptyPage());
  const [versions, live] = await Promise.all([listVersions(page.id, lang), latestVersion(page.id, lang)]);

  // Collect every widget label in the admin language; the browser builds the same config from them.
  const labels: Record<string, string> = {};
  const sections = page.kind === "section" ? [] : await listSections();
  const schedule = await getSchedule(page.id, lang);
  makeConfig((key, english) => (labels[key] = tr(t, `admin.builder.${key}`, english)), page.kind, sections);
  const x = (key: string, english: string, vars?: Record<string, string | number>) => tr(t, `admin.builder.ui.${key}`, english, vars);
  const ui = {
    pages: x("pages", "Pages"),
    statusDraft: x("statusDraft", "Draft"),
    statusPublished: x("statusPublished", "Published"),
    statusChanged: x("statusChanged", "Changed since publish"),
    unsaved: x("unsaved", "Unsaved changes"),
    saved: x("saved", "Draft saved."),
    published: x("published", "Published. The page is live."),
    restored: x("restored", "Version restored as the draft."),
    versions: x("versions", "Versions"),
    preview: x("preview", "Preview"),
    previewFirst: x("previewFirst", "Save the draft to preview it."),
    saveDraft: x("saveDraft", "Save draft"),
    saving: x("saving", "Saving…"),
    publish: x("publish", "Publish"),
    readOnlyLocked: x("readOnlyLocked", "{name} is editing this page. You can look but not change it.", { name: lock.holderName ?? "?" }),
    readOnlyRole: x("readOnlyRole", "Your role can look at pages but not change them."),
    fromEnglish: x("fromEnglish", "This version starts as a copy of the English page. Translate it, then save."),
    language: x("language", "Page language"),
    desktop: x("desktop", "Desktop"),
    tablet: x("tablet", "Tablet"),
    phone: x("phone", "Phone"),
    versionsTitle: x("versionsTitle", "Versions"),
    versionsNone: x("versionsNone", "Not published yet."),
    versionLive: x("versionLive", "Live"),
    versionEarlier: x("versionEarlier", "Earlier"),
    restore: x("restore", "Restore as draft"),
    restoreConfirm: x("restoreConfirm", "Replace the current draft with this version? Unsaved changes are lost."),
    versionsKept: x("versionsKept", "The newest {n} published versions are kept (Settings > General > Pages).", { n: s["pages.keepVersions"] ?? "50" }),
    close: x("close", "Close"),
    publishTitle: x("publishTitle", "Publish \"{title}\" ({lang})?", { title: page.title, lang: lang.toUpperCase() }),
    blockersTitle: x("blockersTitle", "Fix these first:"),
    wordingTitle: x("wordingTitle", "Wording the project does not use:"),
    wordingHelp: x("wordingHelp", "Change it, or confirm it is quoted on purpose (for example in the Terms)."),
    wordingAccept: x("wordingAccept", "I checked it, publish anyway"),
    disclaimerOk: x("disclaimerOk", "The site footer shows the disclaimer on this page."),
    allClear: x("allClear", "No problems found."),
    backToEditor: x("backToEditor", "Back to the editor"),
    scheduledFor: x("scheduledFor", "Goes live {when}"),
    scheduleLabel: x("scheduleLabel", "Or publish later, at (your local time)"),
    scheduleButton: x("scheduleButton", "Schedule"),
    cancelSchedule: x("cancelSchedule", "Cancel the schedule"),
    scheduledDone: x("scheduledDone", "Scheduled. This draft goes live at the time you chose."),
    scheduleCancelled: x("scheduleCancelled", "The schedule was cancelled."),
    scheduleHelp: x("scheduleHelp", "The draft as saved now goes live then. Saving other changes cancels the schedule."),
    leaveWarning: x("leaveWarning", "You have unsaved changes."),
  };

  return (
    <div className="pq-builder">
      <BuilderEditor
        key={`${page.id}-${lang}-${source?.hash ?? "empty"}`}
        pageId={page.id}
        slug={page.slug}
        kind={page.kind}
        backLabel={page.kind === "page" ? ui.pages : page.kind === "post" ? x("posts", "Blog") : page.kind === "section" ? x("sections", "Sections") : x("menus", "Menus")}
        sections={sections}
        schedule={schedule}
        title={page.title}
        lang={lang}
        langs={langs.map((l) => ({ code: l.code, label: l.code === "en" ? "EN" : l.native }))}
        initialData={checked.ok ? checked.data : emptyPage()}
        fromEnglish={draft === null && lang !== "en"}
        status={pageStatus(draft?.hash ?? null, live?.hash ?? null)}
        readOnly={!canEdit || !lock.mine}
        readOnlyText={!canEdit ? ui.readOnlyRole : ui.readOnlyLocked}
        canPublish={canPublish && lock.mine}
        versions={versions.map((v, i) => ({ id: v.id, when: v.publishedAt.slice(0, 16).replace("T", " "), by: v.publishedByName, live: i === 0 }))}
        labels={labels}
        ui={ui}
      />
    </div>
  );
}
