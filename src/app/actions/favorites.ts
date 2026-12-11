"use server";

import { getCurrentMember } from "@/lib/auth/member";
import { validFavorite } from "@/lib/dashboard/rules";
import { toggleFavorite } from "@/lib/dashboard/store";
import { getSettingValues } from "@/lib/settings";

export type StarResult = { status: "ok"; on: boolean } | { status: "signin" | "off" | "bad" | "full" | "error" };

/** Stars or unstars a market or lottery game for the signed-in person. */
export async function toggleStar(kind: string, ref: string): Promise<StarResult> {
  const [member, s] = await Promise.all([getCurrentMember(), getSettingValues()]);
  if (!member) return { status: "signin" };
  if (s["dashboard.on"] !== "1") return { status: "off" };
  if (!validFavorite(kind, ref)) return { status: "bad" };
  const max = Number(s["dashboard.maxFavorites"]) || 50;
  try {
    const r = await toggleFavorite(member.id, kind, ref, max);
    return r.full ? { status: "full" } : { status: "ok", on: r.on };
  } catch {
    return { status: "error" };
  }
}
