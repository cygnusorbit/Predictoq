import { getCurrentMember } from "@/lib/auth/member";
import { getSettingValues } from "@/lib/settings";
import { listFavorites } from "./store";

import { starKey, type StarState } from "./starKey";

export async function starState(): Promise<StarState> {
  const [s, member] = await Promise.all([getSettingValues(), getCurrentMember()]);
  if (s["dashboard.on"] !== "1") return { show: false, signedIn: member !== null, on: new Set() };
  if (!member) return { show: true, signedIn: false, on: new Set() };
  try {
    const list = await listFavorites(member.id);
    return { show: true, signedIn: true, on: new Set(list.map((f) => starKey(f.kind, f.ref))) };
  } catch {
    return { show: true, signedIn: true, on: new Set() };
  }
}
