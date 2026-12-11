"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { getCurrentMember, MEMBER_COOKIE } from "@/lib/auth/member";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { endAllSessions } from "@/lib/auth/sessionVersion";

/** Signs out on this device. A team member is signed out of the team area too: it is the same sign-in. */
export async function memberSignOut(): Promise<void> {
  const member = await getCurrentMember();
  const jar = await cookies();
  jar.delete(MEMBER_COOKIE);
  if (member?.kind === "team") jar.delete(SESSION_COOKIE);
  if (member) await writeAudit(member.actor, "logout", "", "public site");
  redirect("/");
}

/** Ends every sign-in of this person on every device, this one included. */
export async function memberSignOutEverywhere(): Promise<void> {
  const member = await getCurrentMember();
  if (!member) redirect("/login");
  await endAllSessions(member.id);
  const jar = await cookies();
  jar.delete(MEMBER_COOKIE);
  jar.delete(SESSION_COOKIE);
  await writeAudit(member.actor, "logout_all", "", "public site");
  redirect("/login?notice=signedOutAll");
}
