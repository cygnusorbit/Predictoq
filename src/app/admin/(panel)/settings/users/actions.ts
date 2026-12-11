"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { hashPassword } from "@/lib/auth/password";
import { auditName } from "@/lib/auth/memberRules";
import { isRole, isTeamRole } from "@/lib/auth/roles";
import { endAllSessions } from "@/lib/auth/sessionVersion";
import { toDbTime } from "@/lib/time";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Back to the Users page with a message; `view` keeps the add form open after a failed add. */
function done(code: string, view?: "add"): never {
  revalidatePath("/admin/settings/users");
  redirect(`/admin/settings/users?${view ? `view=${view}&` : ""}msg=${code}`);
}

/** True when at least one other active owner exists besides `exceptId`. */
async function otherOwnerExists(exceptId: number): Promise<boolean> {
  const rows = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "owner"), eq(users.status, "active"), ne(users.id, exceptId)))
    .limit(1);
  return rows.length > 0;
}

export async function createUser(formData: FormData): Promise<void> {
  const actor = await requirePermission("users.manage");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const role = String(formData.get("role") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!EMAIL.test(email) || email.length > 200) done("invalid", "add");
  if (!isRole(role) || !isTeamRole(role)) done("invalid", "add");
  if (password.length < 12) done("shortpw", "add");
  try {
    await getDb().insert(users).values({
      email,
      name,
      role,
      status: "active",
      passwordHash: hashPassword(password),
      createdAt: toDbTime(new Date().toISOString()),
    });
  } catch {
    done("exists", "add");
  }
  await writeAudit(actor.email, "user_create", email, `role=${role}`);
  done("created");
}

export async function changeRole(formData: FormData): Promise<void> {
  const actor = await requirePermission("users.manage");
  const id = Number(formData.get("id"));
  const role = String(formData.get("role") ?? "");
  if (!Number.isInteger(id) || !isRole(role) || !isTeamRole(role)) done("invalid");
  if (id === actor.id) done("self");
  const [target] = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) done("invalid");
  if (target.role === "owner" && role !== "owner" && !(await otherOwnerExists(id))) done("lastowner");
  await getDb().update(users).set({ role }).where(eq(users.id, id));
  await writeAudit(actor.email, "role_change", auditName(target), `${target.role} -> ${role}`);
  done("saved");
}

export async function resetTwoStep(formData: FormData): Promise<void> {
  const actor = await requirePermission("users.manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) done("invalid");
  if (id === actor.id) done("self");
  const [target] = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) done("invalid");
  // A reset is account recovery: end the member's sessions too, so only the new setup is trusted.
  await getDb().update(users).set({ totpEnabled: 0, totpSecret: null, totpLastStep: null, recoveryHashes: null, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, id));
  await writeAudit(actor.email, "2fa_reset", auditName(target));
  done("reset");
}

export async function setStatus(formData: FormData): Promise<void> {
  const actor = await requirePermission("users.manage");
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") ?? "");
  if (!Number.isInteger(id) || (status !== "active" && status !== "suspended")) done("invalid");
  if (id === actor.id) done("self");
  const [target] = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) done("invalid");
  if (target.role === "owner" && status === "suspended" && !(await otherOwnerExists(id))) done("lastowner");
  // Suspending also ends their sessions, so activating them again does not bring old sign-ins back.
  await getDb().update(users).set(status === "suspended" ? { status, sessionVersion: sql`${users.sessionVersion} + 1` } : { status }).where(eq(users.id, id));
  await writeAudit(actor.email, "status_change", auditName(target), `${target.status} -> ${status}`);
  done("saved");
}

/** Owner action: ends every session of another member on every device. They sign in again. */
export async function signOutUser(formData: FormData): Promise<void> {
  const actor = await requirePermission("users.manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) done("invalid");
  if (id === actor.id) done("self");
  const [target] = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  if (!target) done("invalid");
  await endAllSessions(id);
  await writeAudit(actor.email, "sessions_ended", auditName(target));
  done("signedout");
}
