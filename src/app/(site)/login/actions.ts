"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { userIdentities, users } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { startMemberSession } from "@/lib/auth/member";
import { auditName, devHandle, devSignInAllowed, safeNext } from "@/lib/auth/memberRules";
import { toDbTime } from "@/lib/time";

/**
 * Test sign-in for development before any provider is connected. Refused in a production build and on any
 * address but localhost (checked here on the server, not only by hiding the form). The same name always
 * signs in to the same test customer.
 */
export async function devSignIn(formData: FormData): Promise<void> {
  if (!devSignInAllowed(process.env.NODE_ENV, (await headers()).get("host"))) redirect("/login");
  const next = safeNext(String(formData.get("next") ?? ""));
  const handle = devHandle(String(formData.get("handle") ?? ""));
  if (!handle) redirect(`/login?error=devName&next=${encodeURIComponent(next)}`);

  const db = getDb();
  const [link] = await db
    .select({ userId: userIdentities.userId })
    .from(userIdentities)
    .where(and(eq(userIdentities.provider, "dev"), eq(userIdentities.providerUserId, handle)))
    .limit(1);
  let uid = link?.userId;
  if (uid === undefined) {
    const now = toDbTime(new Date().toISOString());
    const [res] = await db.insert(users).values({ name: `Test ${handle}`, role: "customer", status: "active", createdAt: now });
    uid = res.insertId;
    await db.insert(userIdentities).values({ userId: uid, provider: "dev", providerUserId: handle, linkedAt: now });
    await writeAudit(auditName({ id: uid, email: null }), "member_create", handle, "test sign-in, localhost");
  }
  const [row] = await db.select().from(users).where(eq(users.id, uid)).limit(1);
  if (!row || row.status !== "active" || row.role !== "customer") redirect(`/login?error=devBlocked&next=${encodeURIComponent(next)}`);
  await startMemberSession(row.id, row.sessionVersion);
  await writeAudit(auditName(row), "login", handle, "test sign-in, localhost");
  redirect(next);
}
