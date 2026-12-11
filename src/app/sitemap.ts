import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { siteOrigin } from "@/lib/builder/feed";
import { listPublishedForSitemap } from "@/lib/builder/store";
import { getSettingValues } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** sitemap.xml (Phase B4): the public app pages that are on, and every published page and post that may be indexed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [h, s] = await Promise.all([headers(), getSettingValues()]);
  const host = h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const site = siteOrigin(process.env.SITE_URL, `${proto}://${host}/`);
  const fixed = ["/", "/library", "/blog", ...(s["modules.markets"] === "1" ? ["/markets"] : []), ...(s["modules.lottery"] === "1" ? ["/lottery"] : [])];
  let built: Awaited<ReturnType<typeof listPublishedForSitemap>> = [];
  try {
    built = await listPublishedForSitemap();
  } catch {
    // The sitemap still lists the app pages when the page tables cannot be read.
  }
  const indexable = built.filter((p) => {
    try {
      return (JSON.parse(p.json) as { root?: { props?: { indexable?: unknown } } }).root?.props?.indexable !== false;
    } catch {
      return false;
    }
  });
  return [
    ...fixed.map((path) => ({ url: `${site}${path === "/" ? "" : path}` })),
    ...indexable.map((p) => ({ url: `${site}${p.kind === "post" ? "/blog" : ""}/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
