import { getCurrentUser } from "@/lib/auth/current";
import { getSettingValues } from "@/lib/settings";

/** "on" for everyone, "preview" for a signed-in team member while the module is off, otherwise "off". */
export async function lotteryAccess(): Promise<"on" | "preview" | "off"> {
  const s = await getSettingValues();
  if (s["modules.lottery"] === "1") return "on";
  return (await getCurrentUser()) !== null ? "preview" : "off";
}
