"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { menuItems, pageDrafts, pages, pageVersions, userIdentities, users } from "@/lib/db/schema";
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

/** True when this member's id is on site content (pages, drafts, published versions, menu items). Deleting them would
 *  leave that work without a name, so they are suspended instead. */
async function hasContent(id: number): Promise<boolean> {
  const db = getDb();
  const counts = await Promise.all([
    db.select({ n: sql<number>`count(*)` }).from(pages).where(or(eq(pages.createdBy, id), eq(pages.updatedBy, id), eq(pages.lockedBy, id))),
    db.select({ n: sql<number>`count(*)` }).from(pageDrafts).where(eq(pageDrafts.updatedBy, id)),
    db.select({ n: sql<number>`count(*)` }).from(pageVersions).where(eq(pageVersions.publishedBy, id)),
    db.select({ n: sql<number>`count(*)` }).from(menuItems).where(eq(menuItems.updatedBy, id)),
  ]);
  return counts.some(([row]) => Number(row?.n ?? 0) > 0);
}

/** Owner action: deletes a team member's account for good. Refused for yourself, the last active Owner, customers, and
 *  members whose name is on site content. Their sign-in identities go with them; their audit log entries stay. */
export async function deleteUser(formData: FormData): Promise<void> {
  const actor = await requirePermission("users.manage");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) done("invalid");
  if (id === actor.id) done("self");
  const [target] = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  if (!target || !isRole(target.role) || !isTeamRole(target.role)) done("invalid");
  if (target.role === "owner" && !(await otherOwnerExists(id))) done("lastowner");
  if (await hasContent(id)) done("hascontent");
  await getDb().delete(userIdentities).where(eq(userIdentities.userId, id));
  await getDb().delete(users).where(eq(users.id, id));
  await writeAudit(actor.email, "user_delete", auditName(target), `role=${target.role}`);
  done("deleted");
}
