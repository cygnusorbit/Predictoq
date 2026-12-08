"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { writeAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/current";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createLimiter } from "@/lib/auth/rateLimit";
import { isRole, isTeamRole } from "@/lib/auth/roles";
import { SESSION_COOKIE, readSecret, signSession } from "@/lib/auth/session";
import { getSettingValues } from "@/lib/settings";
import { toDbTime } from "@/lib/time";

const limiter = createLimiter(5, 15 * 60 * 1000);
// Checked when the email is unknown, so timing does not reveal which emails exist.
let dummyHash: string | undefined;

export async function signIn(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);

  const secret = readSecret();
  if (!secret) redirect("/admin/login?error=config");
  if (!limiter.allow(email || "empty")) redirect("/admin/login?error=wait");

  dummyHash ??= hashPassword("not-a-real-password");
  const [row] = await getDb().select().from(users).where(eq(users.email, email)).limit(1);
  const passwordOk = verifyPassword(password, row?.passwordHash ?? dummyHash);
  const allowed = !!row && row.status === "active" && isRole(row.role) && isTeamRole(row.role);
  if (!row || !passwordOk || !allowed) {
    await writeAudit(email || "unknown", "login_failed");
    redirect("/admin/login?error=bad");
  }

  const minutes = Number((await getSettingValues())["admin.sessionMinutes"] ?? "480");
  const exp = Date.now() + minutes * 60 * 1000;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession({ uid: row.id, exp }, secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: minutes * 60,
  });
  await getDb().update(users).set({ lastLoginAt: toDbTime(new Date().toISOString()) }).where(eq(users.id, row.id));
  await writeAudit(row.email, "login");
  redirect("/admin");
}

export async function signOut(): Promise<void> {
  const user = await getCurrentUser();
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  if (user) await writeAudit(user.email, "logout");
  redirect("/admin/login");
}
