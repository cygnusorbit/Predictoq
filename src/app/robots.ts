import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { siteOrigin } from "@/lib/builder/feed";

export const dynamic = "force-dynamic";

/** robots.txt: everything public may be crawled except the admin, sign-in and member pages; points at the sitemap. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const host = h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const site = siteOrigin(process.env.SITE_URL, `${proto}://${host}/`);
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/auth", "/login", "/account", "/dashboard"] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
