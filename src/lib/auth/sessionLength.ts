/** How long a team sign-in lasts. Pure, so it can be tested without cookies or a database. */

export const rememberAllowed = (settings: Record<string, string>): boolean => settings["admin.rememberAllowed"] === "1";

/** Minutes a new sign-in lasts: the "Keep me signed in" days when asked for and allowed, otherwise the admin session length. */
export function sessionMinutes(settings: Record<string, string>, remember: boolean): number {
  return remember && rememberAllowed(settings) ? Number(settings["admin.rememberDays"]) * 24 * 60 : Number(settings["admin.sessionMinutes"]);
}

/** Audit detail for a sign-in: only kept sign-ins get one, so long-lived sessions are easy to find in the log. */
export const loginDetail = (remembered: boolean, minutes: number): string | undefined => {
  const days = Math.round(minutes / (24 * 60));
  return remembered ? `kept signed in, ${days} ${days === 1 ? "day" : "days"}` : undefined;
};

/**
 * A kept sign-in stays valid only while the admin still allows keeping, and only for the days allowed now:
 * switching it off or lowering the days ends kept sessions that no longer fit (one minute of slack for clock drift).
 */
export function keptSessionAllowed(settings: Record<string, string>, expMs: number, nowMs: number): boolean {
  return rememberAllowed(settings) && expMs - nowMs <= Number(settings["admin.rememberDays"]) * 24 * 60 * 60 * 1000 + 60 * 1000;
}

/** A session cookie is valid only while its version matches the user's. Cookies from before versions existed count as 0. */
export const sessionCurrent = (cookieVersion: number | undefined, userVersion: number): boolean => (cookieVersion ?? 0) === userVersion;
