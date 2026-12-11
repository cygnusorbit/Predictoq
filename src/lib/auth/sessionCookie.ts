import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { SESSION_COOKIE, signSession, verifySession } from "@/lib/auth/session";
import { getSettingValues } from "@/lib/settings";
import { rememberAllowed, sessionMinutes } from "@/lib/auth/sessionLength";
import { toDbTime } from "@/lib/time";

// The short-lived "password was right, now the code" cookie. It is signed with a different key
// than a real session, so it can never be used as one.
export const PENDING_COOKIE = "pq_2fa";
const PENDING_MINUTES = 5;

function pendingKey(secret: string): string {
  return `${secret}:two-step-pending`;
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/** `remember` rides along to the code page, so "Keep me signed in" survives the two-step check. */
export async function setPending(uid: number, secret: string, remember: boolean): Promise<void> {
  const exp = Date.now() + PENDING_MINUTES * 60 * 1000;
  (await cookies()).set(PENDING_COOKIE, signSession({ uid, exp, ...(remember ? { rem: true } : {}) }, pendingKey(secret)), cookieOptions(PENDING_MINUTES * 60));
}

export async function readPending(secret: string): Promise<{ uid: number; remember: boolean } | null> {
  const token = (await cookies()).get(PENDING_COOKIE)?.value;
  if (!token) return null;
  const pending = verifySession(token, pendingKey(secret));
  return pending ? { uid: pending.uid, remember: pending.rem === true } : null;
}

export async function clearPending(): Promise<void> {
  (await cookies()).delete(PENDING_COOKIE);
}

/**
 * Signs the person in: sets the session cookie (stamped with the user's session version) and records the sign-in time.
 * "Keep me signed in" lasts the remember days, but only while the admin allows it.
 */
export async function startSession(uid: number, secret: string, opts: { remember: boolean; version: number }): Promise<{ remembered: boolean; minutes: number }> {
  const settings = await getSettingValues();
  const remembered = opts.remember && rememberAllowed(settings);
  const minutes = sessionMinutes(settings, remembered);
  const exp = Date.now() + minutes * 60 * 1000;
  (await cookies()).set(SESSION_COOKIE, signSession({ uid, exp, v: opts.version, ...(remembered ? { rem: true } : {}) }, secret), cookieOptions(minutes * 60));
  await getDb().update(users).set({ lastLoginAt: toDbTime(new Date().toISOString()) }).where(eq(users.id, uid));
  return { remembered, minutes };
}
