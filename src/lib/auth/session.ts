import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "pq_session";

/** `v`: the user's session version when signed (missing on cookies from before versions). `rem`: "Keep me signed in" was chosen. */
export type SessionPayload = { uid: number; exp: number; v?: number; rem?: boolean };

/** The signing secret, or null when SESSION_SECRET is missing or too short (32+ characters). */
export function readSecret(): string | null {
  const s = process.env.SESSION_SECRET ?? "";
  return s.length >= 32 ? s : null;
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signSession(payload: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifySession(token: string, secret: string, nowMs = Date.now()): SessionPayload | null {
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<SessionPayload>;
    if (typeof parsed.uid !== "number" || typeof parsed.exp !== "number") return null;
    if (parsed.exp <= nowMs) return null;
    return { uid: parsed.uid, exp: parsed.exp, ...(typeof parsed.v === "number" ? { v: parsed.v } : {}), ...(parsed.rem === true ? { rem: true } : {}) };
  } catch {
    return null;
  }
}

/** Signs any small JSON value (for short-lived cookies that are not sessions). Use a purpose-specific key. */
export function signData(value: unknown, key: string): string {
  const body = Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${body}.${sign(body, key)}`;
}

/** The value signed by signData with the same key, or null when the signature does not match. */
export function verifyData(token: string, key: string): unknown {
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, key));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }
}
