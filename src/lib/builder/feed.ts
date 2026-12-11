/** Blog feed (RSS 2.0) and blog helpers. Pure, so they are tested without a database or a server. */

export type FeedPost = { slug: string; title: string; category: string; excerpt: string; publishedAt: string };

const xml = (s: string): string =>
  s
    // Characters XML 1.0 cannot carry at all.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

/** The public address of the site without a trailing slash: SITE_URL when set, else the address of this request. */
export function siteOrigin(siteUrl: string | undefined, requestUrl: string): string {
  const fromEnv = (siteUrl ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^/\s]+$/.test(fromEnv)) return fromEnv;
  try {
    return new URL(requestUrl).origin;
  } catch {
    // A broken Host header must not break the page.
    return "http://localhost";
  }
}

export function rssXml(site: string, title: string, description: string, posts: FeedPost[]): string {
  const items = posts
    .map((p) => {
      const link = `${site}/blog/${encodeURIComponent(p.slug)}`;
      return [
        "    <item>",
        `      <title>${xml(p.title)}</title>`,
        `      <link>${xml(link)}</link>`,
        `      <guid isPermaLink="true">${xml(link)}</guid>`,
        `      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>`,
        p.category ? `      <category>${xml(p.category)}</category>` : null,
        p.excerpt ? `      <description>${xml(p.excerpt)}</description>` : null,
        "    </item>",
      ]
        .filter((l): l is string => l !== null)
        .join("\n");
    })
    .join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${xml(title)}</title>`,
    `    <link>${xml(`${site}/blog`)}</link>`,
    `    <description>${xml(description)}</description>`,
    "    <language>en</language>",
    `    <atom:link href="${xml(`${site}/blog/rss.xml`)}" rel="self" type="application/rss+xml" />`,
    items,
    "  </channel>",
    "</rss>",
    "",
  ]
    .filter((l) => l !== "")
    .join("\n")
    .concat("\n");
}

/** Categories in use, most posts first, then by name. */
export function categoriesOf(posts: { category: string }[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of posts) if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
