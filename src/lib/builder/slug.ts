/** Page addresses for builder pages: predictoq.com/<slug>. Pure, so it can be tested without a database. */

/**
 * Top-level addresses a builder page can never take: pages of the app, and addresses kept for later plans
 * or for the server. slug.test.ts fails if a folder under src/app/(site) is missing here.
 */
export const RESERVED_SLUGS = [
  "account",
  "admin",
  "api",
  "brand",
  "library",
  "login",
  "lottery",
  "markets",
  "style-guide",
  // Kept for later plans and for the server.
  "assets",
  "auth",
  "blog",
  "dashboard",
  "feed",
  "media",
  "p",
  "pages",
  "rss",
  "search",
  "site-footer",
  "site-header",
  "static",
] as const;

export const SLUG_MAX = 80;
export const TITLE_MAX = 200;

export type SlugError = "empty" | "format" | "tooLong" | "reserved";
export type SlugCheck = { ok: true; slug: string } | { ok: false; code: SlugError };

/** Small letters, digits and single dashes between them; not an address the app uses. */
export function checkSlug(raw: string): SlugCheck {
  const slug = raw.trim().toLowerCase();
  if (slug === "") return { ok: false, code: "empty" };
  if (slug.length > SLUG_MAX) return { ok: false, code: "tooLong" };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return { ok: false, code: "format" };
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) return { ok: false, code: "reserved" };
  return { ok: true, slug };
}

/** "About Predictoq!" becomes "about-predictoq". Letters outside a to z (a Thai title, say) drop out, and the editor types the address. */
export function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");
}

/** Page title: 1 to 200 characters after trimming. Returns the clean title, or null. */
export function cleanTitle(raw: string): string | null {
  const title = raw.trim().replace(/\s+/g, " ");
  return title.length >= 1 && title.length <= TITLE_MAX ? title : null;
}
