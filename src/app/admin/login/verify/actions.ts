"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { createLimiter } from "@/lib/auth/rateLimit";
import { auditName } from "@/lib/auth/memberRules";
import { isRole, isTeamRole } from "@/lib/auth/roles";
import { readSecret } from "@/lib/auth/session";
import { clearPending, readPending, startSession } from "@/lib/auth/sessionCookie";
import { loginDetail } from "@/lib/auth/sessionLength";
import { evaluateFactor } from "@/lib/auth/totp";

const limiter = createLimiter(5, 15 * 60 * 1000);

export async function verifyCode(formData: FormData): Promise<void> {
  const secret = readSecret();
  if (!secret) redirect("/admin/login?error=config");
  const pending = await readPending(secret);
  if (pending === null) redirect("/admin/login?error=expired");
  const { uid, remember } = pending;
  if (!limiter.allow(String(uid))) redirect("/admin/login/verify?error=wait");

  const [row] = await getDb().select().from(users).where(eq(users.id, uid)).limit(1);
  const allowed = !!row && row.status === "active" && isRole(row.role) && isTeamRole(row.role) && row.totpEnabled === 1;
  if (!row || !allowed) {
    await clearPending();
    redirect("/admin/login?error=expired");
  }

  const factor = evaluateFactor(row, String(formData.get("code") ?? ""), secret);
  if (!factor) {
    await writeAudit(auditName(row), "login_2fa_failed");
    redirect("/admin/login/verify?error=bad");
  }

  if (factor.kind === "totp") {
    await getDb().update(users).set({ totpLastStep: factor.step }).where(eq(users.id, row.id));
  } else {
    await getDb().update(users).set({ recoveryHashes: JSON.stringify(factor.hashes) }).where(eq(users.id, row.id));
    await writeAudit(auditName(row), "login_recovery_used", "", `${factor.hashes.length} left`);
  }
  await clearPending();
  const started = await startSession(row.id, secret, { remember, version: row.sessionVersion });
  await writeAudit(auditName(row), "login", "", loginDetail(started.remembered, started.minutes));
  redirect("/admin");
}

export async function cancelVerify(): Promise<void> {
  await clearPending();
  redirect("/admin/login");
}
