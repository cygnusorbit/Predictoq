"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/current";
import { verifyPassword } from "@/lib/auth/password";
import { createLimiter } from "@/lib/auth/rateLimit";
import { readSecret } from "@/lib/auth/session";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { decryptSecret, encryptSecret, evaluateFactor, generateRecoveryCodes, generateSecret, hashRecoveryCode, verifyTotp } from "@/lib/auth/totp";

export type CodesState = { error?: string; codes?: string[] };

async function msg(key: string, fallback: string): Promise<string> {
  return tr(await getT(), `admin.security.${key}`, fallback);
}

const limiter = createLimiter(5, 15 * 60 * 1000);

async function me() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  const secret = readSecret();
  if (!secret) redirect("/admin/login?error=config");
  const [row] = await getDb().select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!row) redirect("/admin/login");
  return { user, secret, row };
}

/** Makes a new secret. Two-step stays off until the first code from the app is confirmed. */
export async function startEnrol(): Promise<void> {
  const { user, secret, row } = await me();
  if (row.totpEnabled === 1) redirect("/admin/security");
  await getDb().update(users).set({ totpSecret: encryptSecret(generateSecret(), secret), totpEnabled: 0, totpLastStep: null }).where(eq(users.id, user.id));
  redirect("/admin/security");
}

export async function confirmEnrol(_prev: CodesState, formData: FormData): Promise<CodesState> {
  const { user, secret, row } = await me();
  if (row.totpEnabled === 1 || !row.totpSecret) return { error: await msg("err.restart", "Start the set-up again.") };
  if (!limiter.allow(`enrol:${user.id}`)) return { error: await msg("flash.wait", "Too many attempts. Wait 15 minutes.") };
  const plain = decryptSecret(row.totpSecret, secret);
  const step = plain ? verifyTotp(plain, String(formData.get("code") ?? ""), Date.now(), null) : null;
  if (step === null) return { error: await msg("err.enrolBad", "That code is not correct. Check the app and try the next code.") };
  const codes = generateRecoveryCodes();
  await getDb()
    .update(users)
    .set({ totpEnabled: 1, totpLastStep: step, recoveryHashes: JSON.stringify(codes.map(hashRecoveryCode)) })
    .where(eq(users.id, user.id));
  await writeAudit(user.email, "2fa_enabled");
  return { codes };
}

export async function regenerateCodes(_prev: CodesState, formData: FormData): Promise<CodesState> {
  const { user, secret, row } = await me();
  if (row.totpEnabled !== 1) return { error: await msg("err.notOn", "Two-step is not on.") };
  if (!limiter.allow(`regen:${user.id}`)) return { error: await msg("flash.wait", "Too many attempts. Wait 15 minutes.") };
  const factor = evaluateFactor(row, String(formData.get("code") ?? ""), secret);
  if (!factor) return { error: await msg("flash.bad", "That code is not correct, or it was already used.") };
  const codes = generateRecoveryCodes();
  await getDb()
    .update(users)
    .set({ recoveryHashes: JSON.stringify(codes.map(hashRecoveryCode)), ...(factor.kind === "totp" ? { totpLastStep: factor.step } : {}) })
    .where(eq(users.id, user.id));
  await writeAudit(user.email, "recovery_regenerated");
  return { codes };
}

export async function disableTwoStep(formData: FormData): Promise<void> {
  const { user, secret, row } = await me();
  if (row.totpEnabled !== 1) redirect("/admin/security");
  if (!limiter.allow(`off:${user.id}`)) redirect("/admin/security?msg=wait");
  // The signed-in owner may turn their own two-step off with a current code, a recovery code, or the account password.
  const proof = String(formData.get("code") ?? "").slice(0, 200);
  if (!evaluateFactor(row, proof, secret) && !(row.passwordHash !== null && verifyPassword(proof, row.passwordHash))) redirect("/admin/security?msg=bad");
  await getDb().update(users).set({ totpEnabled: 0, totpSecret: null, totpLastStep: null, recoveryHashes: null }).where(eq(users.id, user.id));
  await writeAudit(user.email, "2fa_disabled");
  redirect("/admin/security?msg=off");
}
