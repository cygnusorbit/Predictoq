import { getCurrentUser, type CurrentUser } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";

/** For route handlers: the signed-in team member allowed to manage lottery data, or null. */
export async function lotteryAdmin(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && can(user.role, "settings.edit") ? user : null;
}

export const isCsvGame = (g: unknown): g is "sg_toto" | "sg_4d" | "th_glo" => g === "sg_toto" || g === "sg_4d" || g === "th_glo";
