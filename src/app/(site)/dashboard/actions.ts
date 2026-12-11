"use server";

import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth/member";
import { changeLayout, DASH_WIDGETS, isLayoutOp } from "@/lib/dashboard/rules";
import { getLayout, resetLayout, saveLayout } from "@/lib/dashboard/store";

/** "Customize" form: the Toggle-Slide of every widget, and an optional move (button value "<widget>:up|down"). */
export async function saveLayoutAction(fd: FormData): Promise<void> {
  const member = await getCurrentMember();
  if (!member) redirect("/login?next=%2Fdashboard");
  let layout = await getLayout(member.id);
  for (const id of DASH_WIDGETS) {
    const v = fd.get(`on_${id}`);
    if (v === "1" || v === "0") layout = changeLayout(layout, id, v === "1" ? "show" : "hide");
  }
  const [id, op] = String(fd.get("move") ?? "").split(":");
  if (isLayoutOp(op) && (op === "up" || op === "down")) layout = changeLayout(layout, id, op);
  await saveLayout(member.id, layout);
  redirect("/dashboard?saved=1#customize");
}

export async function resetLayoutAction(): Promise<void> {
  const member = await getCurrentMember();
  if (!member) redirect("/login?next=%2Fdashboard");
  await resetLayout(member.id);
  redirect("/dashboard?reset=1");
}
