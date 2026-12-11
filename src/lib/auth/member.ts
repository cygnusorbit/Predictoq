import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/current";
import { auditName, memberSessionMinutes, safeNext } from "@/lib/auth/memberRules";
import { readSecret, signSession, verifySession } from "@/lib/auth/session";
import { cookieOptions } from "@/lib/auth/sessionCookie";
import { sessionCurrent } from "@/lib/auth/sessionLength";
import { getSettingValues } from "@/lib/settings";
import { toDbTime } from "@/lib/time";

/** Customer sign-in cookie. The team keeps its own cookie (pq_session). */
export const MEMBER_COOKIE = "pq_member";

/** Signed with its own key, so a team cookie can never pass as a customer cookie, or the other way round. */
const memberKey = (secret: string): string => `${secret}:member`;

/** `actor` is the name written in the audit log: the team email, or "member:<id>" for a customer. */
export type Member = { id: number; name: string; kind: "customer" | "team"; actor: string };

/**
 * Who is signed in on the public site, checked against the database on every request.
 * A team member signed in to /admin counts as signed in here too.
 */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const team = await getCurrentUser();
  if (team) return { id: team.id, name: team.name || team.email, kind: "team", actor: team.email };
  const secret = readSecret();
  if (!secret) return null;
  const token = (await cookies()).get(MEMBER_COOKIE)?.value;
  if (!token) return null;
  const session = verifySession(token, memberKey(secret));
  if (!session) return null;
  try {
    const [row] = await getDb().select().from(users).where(eq(users.id, session.uid)).limit(1);
    if (!row || row.status !== "active" || row.role !== "customer") return null;
    // "Sign out all devices" or a suspension raised the version: this cookie is from before that.
    if (!sessionCurrent(session.v, row.sessionVersion)) return null;
    return { id: row.id, name: row.name, kind: "customer", actor: auditName(row) };
  } catch {
    return null;
  }
});

/** Server-side gate for members-only pages: sends a visitor to sign in, then back to `path`. */
export async function requireMember(path: string): Promise<Member> {
  const member = await getCurrentMember();
  if (!member) redirect(`/login?next=${encodeURIComponent(safeNext(path))}`);
  return member;
}

/** Signs a customer in on this device for the customer sign-in length, stamped with their session version. */
export async function startMemberSession(uid: number, version: number): Promise<void> {
  const secret = readSecret();
  if (!secret) throw new Error("SESSION_SECRET is missing or shorter than 32 characters");
  const minutes = memberSessionMinutes(await getSettingValues());
  const exp = Date.now() + minutes * 60 * 1000;
  (await cookies()).set(MEMBER_COOKIE, signSession({ uid, exp, v: version }, memberKey(secret)), cookieOptions(minutes * 60));
  await getDb().update(users).set({ lastLoginAt: toDbTime(new Date().toISOString()) }).where(eq(users.id, uid));
}
