/** Shared by the two Google sign-in routes (a route file may only export its request handlers). */
export const OAUTH_COOKIE = "pq_oauth";
export const oauthKey = (secret: string): string => `${secret}:oauth`;
/** Must be listed exactly in the Google Cloud client as an authorized redirect URI. */
export const googleRedirectUri = (): string => `${(process.env.SITE_URL ?? "").replace(/\/+$/, "")}/auth/google/callback`;
