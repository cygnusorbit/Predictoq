import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { can, isRole, isTeamRole, type Permission, type Role } from "@/lib/auth/roles";
import { SESSION_COOKIE, readSecret, verifySession } from "@/lib/auth/session";
import { keptSessionAllowed, sessionCurrent } from "@/lib/auth/sessionLength";
import { twoStepApplies } from "@/lib/auth/twoStepMode";
import { getSettingValues } from "@/lib/settings";

export type CurrentUser = { id: number; email: string; name: string; role: Role; totpEnabled: boolean };

/** The signed-in team member, checked against the database on every request. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const secret = readSecret();
  if (!secret) return null;
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = verifySession(token, secret);
  if (!session) return null;
  try {
    const [row] = await getDb().select().from(users).where(eq(users.id, session.uid)).limit(1);
    if (!row || row.status !== "active" || !isRole(row.role) || !isTeamRole(row.role)) return null;
    // "Sign out all devices", suspend or a two-step reset raised the version: this cookie is from before that.
    if (!sessionCurrent(session.v, row.sessionVersion)) return null;
    // A kept sign-in follows the admin's current "Keep me signed in" settings.
    if (session.rem && !keptSessionAllowed(await getSettingValues(), session.exp, Date.now())) return null;
    return { id: row.id, email: row.email ?? "", name: row.name, role: row.role, totpEnabled: row.totpEnabled === 1 && !!row.totpSecret };
  } catch {
    return null;
  }
}

/** Server-side permission check. Sends the visitor to sign in, or back to the overview when not allowed. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  // When the team requires two-step, nobody gets past this point without it set up.
  if (twoStepApplies() && !user.totpEnabled && (await getSettingValues())["admin.twoStep"] === "1") redirect("/admin/security?required=1");
  if (!can(user.role, permission)) redirect(permission === "admin.view" ? "/admin/login" : "/admin?denied=1");
  return user;
}
