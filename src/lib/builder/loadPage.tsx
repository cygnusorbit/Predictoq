import { cache } from "react";
import type { Metadata } from "next";
import { Render } from "@puckeditor/core/rsc";
import { tr } from "@/lib/adminT";
import { getCurrentUser } from "@/lib/auth/current";
import { getCurrentMember } from "@/lib/auth/member";
import { can } from "@/lib/auth/roles";
import { liveWidget } from "@/lib/builder/live";
import { checkPageData, type PageData } from "@/lib/builder/pageData";
import { checkSlug } from "@/lib/builder/slug";
import { draftBySlug, publishedBySlug, publishedLangs, type PageKind, type PageRow } from "@/lib/builder/store";
import { englishConfig } from "@/lib/builder/widgets";
import { LANGUAGES } from "@/lib/languages";
import { isLocale, type Locale } from "@/lib/locale";
import { getSettingValues } from "@/lib/settings";
import { viewerOf } from "@/lib/site/parts";
import { fromDbTime } from "@/lib/time";
import { getLocale, getT } from "@/lib/t";

/**
 * Loading and drawing a builder page or blog post, shared by /<slug> and /blog/<slug>.
 * ?preview=1 shows the unpublished draft, only to team members who may see pages.
 * ?lang=<code> picks a language version (a language that is switched on); otherwise the visitor's language.
 */
export type LoadedPage = { row: PageRow; title: string; data: PageData; preview: boolean; lang: Locale; asked: boolean; langs: Locale[]; path: string };

export const loadBuilderPage = cache(async (slug: string, previewAsked: boolean, langAsked: string | undefined, kind: PageKind): Promise<LoadedPage | null> => {
  const s = checkSlug(slug);
  if (!s.ok) return null;
  const [locale, settings] = await Promise.all([getLocale(), getSettingValues()]);
  const enabled = LANGUAGES.filter((l) => l.setting === null || settings[l.setting] === "1").map((l) => l.code as Locale);
  let preview = false;
  if (previewAsked) {
    const user = await getCurrentUser();
    preview = user !== null && can(user.role, "pages.view");
  }
  // A preview may look at any language; the public only at languages that are switched on.
  const asked = langAsked !== undefined && isLocale(langAsked) && (preview || enabled.includes(langAsked));
  const lang: Locale = asked ? (langAsked as Locale) : locale;
  const found = preview ? await draftBySlug(s.slug, lang, kind) : await publishedBySlug(s.slug, lang, kind);
  if (!found) return null;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(found.json);
  } catch {
    return null;
  }
  // Stored data was checked when saved; check again so a damaged row can never render unchecked.
  const checked = checkPageData(parsed);
  if (!checked.ok) return null;
  const langs = (await publishedLangs(found.page.id)).filter((l): l is Locale => isLocale(l) && enabled.includes(l));
  const path = `${kind === "post" ? "/blog" : ""}/${s.slug}`;
  return { row: found.page, title: found.page.title, data: checked.data, preview, lang: found.lang, asked, langs, path };
});

/**
 * Search and sharing details (Phase B7): title, description, canonical address, language versions (hreflang),
 * and the share image for link previews. Previews and pages switched off for search are not indexed.
 */
export function builderMetadata(page: LoadedPage): Metadata {
  const root = page.data.root.props;
  const title = typeof root.title === "string" && root.title !== "" ? root.title : page.title;
  const description = typeof root.description === "string" && root.description !== "" ? root.description : undefined;
  const image = typeof root.ogImage === "string" && root.ogImage !== "" ? root.ogImage : undefined;
  const canonical = page.asked ? `${page.path}?lang=${page.lang}` : page.path;
  const languages: Record<string, string> = {};
  if (page.langs.length > 1) {
    for (const l of page.langs) languages[l] = `${page.path}?lang=${l}`;
    languages["x-default"] = page.path;
  }
  const isPost = page.row.kind === "post";
  return {
    title,
    description,
    robots: page.preview || root.indexable === false ? { index: false, follow: false } : undefined,
    alternates: { canonical, ...(Object.keys(languages).length > 0 ? { languages } : {}) },
    openGraph: {
      title,
      description,
      url: canonical,
      type: isPost ? "article" : "website",
      locale: page.lang === "th" ? "th_TH" : "en_US",
      ...(isPost && page.row.firstPublishedAt ? { publishedTime: fromDbTime(page.row.firstPublishedAt) } : {}),
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, ...(image ? { images: [image] } : {}) },
  };
}

/** The page's widgets, drawn on the server for the person looking, with the preview notice when it is a draft. */
export async function BuilderBody({ page }: { page: LoadedPage }) {
  const t = page.preview ? await getT() : null;
  return (
    // The language of the version shown, which can differ from the site's language (English fallback, ?lang=).
    <div lang={page.lang}>
      {page.preview && t ? <div className="notice pb-preview" role="status">{tr(t, "app.builder.preview", "Preview of the draft. Visitors see the published version.")}</div> : null}
      <Render config={englishConfig()} data={page.data as never} metadata={{ viewer: viewerOf(await getCurrentMember()), live: liveWidget, lang: page.lang }} />
    </div>
  );
}
