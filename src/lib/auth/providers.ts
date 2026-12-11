import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Sign-in with Telegram and Google, without an auth library (same approach as the two-step sign-in).
 * Pure functions, tested; the routes in src/app/auth/ use them.
 */

export type ProviderName = "telegram" | "google";
export type ProviderIdentity = { provider: ProviderName; providerUserId: string; name: string };

/**
 * Telegram Login Widget check (https://core.telegram.org/widgets/login#checking-authorization):
 * the hash is HMAC-SHA256 of the sorted "key=value" lines, keyed with SHA-256 of the bot token.
 * Logins older than `maxAgeSec` (default one day) are refused, so a copied link cannot be reused later.
 */
export function verifyTelegram(params: Record<string, string>, botToken: string, nowSec: number, maxAgeSec = 86_400): { ok: true; identity: ProviderIdentity } | { ok: false; code: "missing" | "hash" | "old" } {
  const { hash, ...rest } = params;
  if (!hash || !rest.id || !rest.auth_date || !/^\d{1,20}$/.test(rest.id) || !/^[0-9a-f]{64}$/.test(hash)) return { ok: false, code: "missing" };
  const allowed = ["id", "first_name", "last_name", "username", "photo_url", "auth_date"];
  const fields = Object.keys(rest).filter((k) => allowed.includes(k)).sort();
  const check = fields.map((k) => `${k}=${rest[k]}`).join("\n");
  const secret = createHash("sha256").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(check).digest();
  const given = Buffer.from(hash, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, code: "hash" };
  const age = nowSec - Number(rest.auth_date);
  if (!Number.isFinite(age) || age > maxAgeSec || age < -300) return { ok: false, code: "old" };
  const name = [rest.first_name, rest.last_name].filter(Boolean).join(" ").trim() || rest.username || `Telegram ${rest.id}`;
  return { ok: true, identity: { provider: "telegram", providerUserId: rest.id, name: name.slice(0, 120) } };
}

/** Random URL-safe value (state, nonce, PKCE verifier). */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");
/** PKCE S256 challenge for a verifier. */
export const pkceChallenge = (verifier: string): string => createHash("sha256").update(verifier).digest("base64url");

/** Reads the claims of a JWT without checking its signature: only for an id_token received directly from Google's token endpoint over HTTPS. */
export function jwtClaims(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as unknown;
    return typeof claims === "object" && claims !== null && !Array.isArray(claims) ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Checks a Google id_token's claims: issuer, audience (our client id), expiry and the nonce we sent. */
export function checkGoogleClaims(c: Record<string, unknown> | null, opts: { clientId: string; nonce: string; nowSec: number }): { ok: true; identity: ProviderIdentity } | { ok: false; code: "claims" | "audience" | "expired" | "nonce" } {
  if (!c || typeof c.sub !== "string" || c.sub === "") return { ok: false, code: "claims" };
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") return { ok: false, code: "claims" };
  if (c.aud !== opts.clientId) return { ok: false, code: "audience" };
  if (typeof c.exp !== "number" || c.exp <= opts.nowSec) return { ok: false, code: "expired" };
  if (c.nonce !== opts.nonce) return { ok: false, code: "nonce" };
  const email = typeof c.email === "string" ? c.email : "";
  const name = (typeof c.name === "string" && c.name.trim()) || email.split("@")[0] || "Google user";
  return { ok: true, identity: { provider: "google", providerUserId: c.sub, name: name.slice(0, 120) } };
}

/** The Google sign-in address (authorization code flow with PKCE). */
export function googleAuthUrl(o: { clientId: string; redirectUri: string; state: string; nonce: string; challenge: string }): string {
  const q = new URLSearchParams({
    client_id: o.clientId,
    redirect_uri: o.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: o.state,
    nonce: o.nonce,
    code_challenge: o.challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
}

/** A provider works only when its Settings switch is on and its keys are set in the environment. */
export function providerReady(name: ProviderName, settings: Record<string, string>, env: Record<string, string | undefined>): boolean {
  if (settings[`login.${name}`] !== "1") return false;
  if (name === "telegram") return !!env.TELEGRAM_BOT_TOKEN && !!env.TELEGRAM_BOT_USERNAME;
  return !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET && !!env.SITE_URL;
}
