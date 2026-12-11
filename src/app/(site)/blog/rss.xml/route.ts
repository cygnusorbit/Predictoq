import { runScheduledSoon } from "@/lib/builder/scheduler";
import { rssXml, siteOrigin } from "@/lib/builder/feed";
import { listPosts } from "@/lib/builder/store";
import { getBrand } from "@/lib/brand";

export const dynamic = "force-dynamic";

/** RSS 2.0 feed of the newest 20 blog posts (Phase B4). */
export async function GET(request: Request): Promise<Response> {
  await runScheduledSoon();
  const [posts, brand] = await Promise.all([listPosts(20).catch(() => []), getBrand()]);
  const name = brand.appName || "Predictoq";
  const body = rssXml(siteOrigin(process.env.SITE_URL, request.url), `${name} blog`, `News and notes from ${name}`, posts);
  return new Response(body, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
