"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { LANGUAGES } from "@/lib/languages";
import { getStoredSettings, saveSetting } from "@/lib/settings";
import { findDef } from "@/lib/settingsDefs";

export async function saveLanguages(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const stored = await getStoredSettings();
  for (const l of LANGUAGES) {
    if (l.setting === null) continue;
    const raw = formData.get(l.setting);
    if (raw === null) continue;
    const value = String(raw) === "1" ? "1" : "0";
    const before = stored.get(l.setting)?.value ?? findDef(l.setting)?.factory ?? "0";
    if (value === before) continue;
    await saveSetting(l.setting, value, actor.email);
    await writeAudit(actor.email, "setting_change", l.setting, `${before} -> ${value}`);
  }
  revalidatePath("/", "layout");
  redirect("/admin/settings/languages?saved=1");
}
