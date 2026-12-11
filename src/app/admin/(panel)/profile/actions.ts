"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/current";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { endAllSessions } from "@/lib/auth/sessionVersion";

/** Ends every session of the signed-in member on every device, this one included. */
export async function signOutEverywhere(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  await endAllSessions(user.id);
  (await cookies()).delete(SESSION_COOKIE);
  await writeAudit(user.email, "logout_all");
  redirect("/admin/login?notice=signedOutAll");
}
