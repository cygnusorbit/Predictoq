import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { SESSION_COOKIE, signSession, verifySession } from "@/lib/auth/session";
import { getSettingValues } from "@/lib/settings";
import { toDbTime } from "@/lib/time";

// The short-lived "password was right, now the code" cookie. It is signed with a different key
// than a real session, so it can never be used as one.
export const PENDING_COOKIE = "pq_2fa";
const PENDING_MINUTES = 5;

function pendingKey(secret: string): string {
  return `${secret}:two-step-pending`;
}

function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function setPending(uid: number, secret: string): Promise<void> {
  const exp = Date.now() + PENDING_MINUTES * 60 * 1000;
  (await cookies()).set(PENDING_COOKIE, signSession({ uid, exp }, pendingKey(secret)), cookieOptions(PENDING_MINUTES * 60));
}

export async function readPending(secret: string): Promise<number | null> {
  const token = (await cookies()).get(PENDING_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token, pendingKey(secret))?.uid ?? null;
}

export async function clearPending(): Promise<void> {
  (await cookies()).delete(PENDING_COOKIE);
}

/** Signs the person in: sets the session cookie and records the sign-in time. */
export async function startSession(uid: number, secret: string): Promise<void> {
  const minutes = Number((await getSettingValues())["admin.sessionMinutes"] ?? "480");
  const exp = Date.now() + minutes * 60 * 1000;
  (await cookies()).set(SESSION_COOKIE, signSession({ uid, exp }, secret), cookieOptions(minutes * 60));
  await getDb().update(users).set({ lastLoginAt: toDbTime(new Date().toISOString()) }).where(eq(users.id, uid));
}
