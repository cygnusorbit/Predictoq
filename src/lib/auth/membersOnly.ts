import { getCurrentMember } from "@/lib/auth/member";
import { getSettingValues } from "@/lib/settings";

/** Members-only switches (Settings > General > Members only). Phase A3. */
export type MembersOnlyKey = "members.picks" | "members.search" | "members.games";

/** True when the switch is on and nobody is signed in, so the feature shows "Sign in to use this" instead. */
export async function lockedForViewer(key: MembersOnlyKey): Promise<boolean> {
  const values = await getSettingValues();
  if (values[key] !== "1") return false;
  return (await getCurrentMember()) === null;
}

/** The same answer for API routes: a 401 the page can show as "Sign in to use this", or null to carry on. */
export async function membersOnlyResponse(key: MembersOnlyKey): Promise<Response | null> {
  return (await lockedForViewer(key)) ? Response.json({ status: "signin" }, { status: 401 }) : null;
}
