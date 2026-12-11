import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { consents, userIdentities, users } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { startMemberSession } from "@/lib/auth/member";
import { auditName, safeNext } from "@/lib/auth/memberRules";
import type { ProviderIdentity } from "@/lib/auth/providers";
import { readSecret, signData, verifyData } from "@/lib/auth/session";
import { cookieOptions } from "@/lib/auth/sessionCookie";
import { toDbTime } from "@/lib/time";

/** After a provider sign-in: an existing account signs in; a new one goes to /login/welcome (age and terms) first. */
const JOIN_COOKIE = "pq_join";
const JOIN_MINUTES = 15;
const joinKey = (secret: string): string => `${secret}:join`;
type Pending = ProviderIdentity & { next: string; exp: number };

/** Returns where to send the browser next. */
export async function finishProviderSignIn(identity: ProviderIdentity, nextRaw: string | null): Promise<string> {
  const next = safeNext(nextRaw);
  const secret = readSecret();
  if (!secret) return "/login?error=config";
  const [row] = await getDb()
    .select({ id: users.id, email: users.email, role: users.role, status: users.status, sessionVersion: users.sessionVersion })
    .from(userIdentities)
    .innerJoin(users, eq(users.id, userIdentities.userId))
    .where(and(eq(userIdentities.provider, identity.provider), eq(userIdentities.providerUserId, identity.providerUserId)))
    .limit(1);
  if (row) {
    if (row.status !== "active") return "/login?error=suspended";
    if (row.role !== "customer") return "/login?error=team";
    await startMemberSession(row.id, row.sessionVersion);
    await writeAudit(auditName(row), "login", "", identity.provider);
    return next;
  }
  const pending: Pending = { ...identity, next, exp: Date.now() + JOIN_MINUTES * 60 * 1000 };
  (await cookies()).set(JOIN_COOKIE, signData(pending, joinKey(secret)), cookieOptions(JOIN_MINUTES * 60));
  return "/login/welcome";
}

/** The provider identity waiting for the age and terms step, or null (none, changed, or older than 15 minutes). */
export async function readPendingJoin(): Promise<Pending | null> {
  const secret = readSecret();
  const token = (await cookies()).get(JOIN_COOKIE)?.value;
  if (!secret || !token) return null;
  const v = verifyData(token, joinKey(secret)) as Partial<Pending> | null;
  if (!v || (v.provider !== "telegram" && v.provider !== "google") || typeof v.providerUserId !== "string" || typeof v.name !== "string" || typeof v.exp !== "number" || v.exp < Date.now()) return null;
  return { provider: v.provider, providerUserId: v.providerUserId, name: v.name, next: safeNext(v.next), exp: v.exp };
}

/**
 * Creates the customer account, its provider identity and the consents in one transaction, then signs in.
 * The unique key on (provider, provider user id) stops a second account for the same Telegram or Google account.
 */
export async function createJoinedAccount(p: Pending, termsVersion: string): Promise<{ ok: true; next: string } | { ok: false; code: "exists" }> {
  const now = toDbTime(new Date().toISOString());
  let uid = 0;
  let version = 0;
  try {
    await getDb().transaction(async (tx) => {
      const [res] = await tx.insert(users).values({ name: p.name, role: "customer", status: "active", createdAt: now });
      uid = res.insertId;
      await tx.insert(userIdentities).values({ userId: uid, provider: p.provider, providerUserId: p.providerUserId, linkedAt: now });
      await tx.insert(consents).values([
        { userId: uid, document: "age-18", version: "1", acceptedAt: now },
        { userId: uid, document: "terms", version: termsVersion, acceptedAt: now },
        { userId: uid, document: "disclaimer", version: termsVersion, acceptedAt: now },
      ]);
    });
  } catch {
    return { ok: false, code: "exists" };
  }
  (await cookies()).delete(JOIN_COOKIE);
  await startMemberSession(uid, version);
  await writeAudit(auditName({ id: uid, email: null }), "member_create", p.provider, `terms ${termsVersion}`);
  return { ok: true, next: p.next };
}
