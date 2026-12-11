/** Rules for signing in on the public site (customers, and team members on the public pages). Pure, so they can be tested without cookies or a database. */

/** How a user is named in the audit log and on the Users page: the email, or "member:<id>" for a customer without one. */
export const auditName = (user: { id: number; email: string | null }): string => user.email ?? `member:${user.id}`;

/** Choices of Settings > Site > "Main menu shows to". */
export const MENU_AUDIENCES = ["everyone", "members"] as const;

/** The main menu (side menu and phone tab bar) shows to everyone, or only to people who are signed in. Hiding it never locks a page. */
export function menuVisible(audience: string | undefined, signedIn: boolean): boolean {
  return audience === "everyone" || signedIn;
}

/** Minutes a customer sign-in lasts (Settings > Customer login > "Customer sign-in lasts", in days). */
export const memberSessionMinutes = (settings: Record<string, string>): number => Number(settings["customer.sessionDays"]) * 24 * 60;

/**
 * Where to go after signing in. Only a path on this site is kept: no other host, no "//" or back-slash trick,
 * no control characters, and never back to the sign-in page. Anything else goes to the account page.
 */
export function safeNext(raw: string | null | undefined, fallback = "/account"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\x00-\x1f]/.test(raw)) return fallback;
  if (raw === "/login" || raw.startsWith("/login?") || raw.startsWith("/login/")) return fallback;
  return raw.slice(0, 300);
}

/** The test sign-in exists on the owner's computer only: never in a production build, and only when the page was opened on localhost. */
export function devSignInAllowed(nodeEnv: string | undefined, host: string | null | undefined): boolean {
  if (nodeEnv === "production") return false;
  const name = (host ?? "").toLowerCase().replace(/:\d+$/, "");
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]";
}

/** Name typed on the test sign-in form, kept to letters, digits, dot, dash and underscore. Null when fewer than 2 are left. */
export function devHandle(raw: string): string | null {
  const v = raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 40);
  return v.length >= 2 ? v : null;
}
