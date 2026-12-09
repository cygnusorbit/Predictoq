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
import { SESSION_COOKIE, readSecret } from "@/lib/auth/session";
import { clearPending, setPending, startSession } from "@/lib/auth/sessionCookie";
import { twoStepApplies } from "@/lib/auth/twoStepMode";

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

  // Password is right. Anyone who set up two-step still has to give the code before a session starts.
  if (twoStepApplies() && row.totpEnabled === 1 && row.totpSecret) {
    await setPending(row.id, secret);
    redirect("/admin/login/verify");
  }

  await clearPending();
  await startSession(row.id, secret);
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
