"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { getStoredSettings, saveSetting } from "@/lib/settings";
import { checkAccuracyRange, HIDDEN_GROUPS, SETTING_DEFS, validateSetting } from "@/lib/settingsDefs";

export async function saveSettings(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const intent = String(formData.get("intent") ?? "save");
  const stored = await getStoredSettings();
  const errors: string[] = [];
  const changes: { key: string; value: string; before: string; asDefault: boolean }[] = [];

  for (const def of SETTING_DEFS) {
    if (HIDDEN_GROUPS.includes(def.group)) continue;
    const before = stored.get(def.key)?.value ?? def.factory;
    let next: string;
    if (intent === "reset") {
      next = stored.get(def.key)?.adminDefault ?? def.factory;
    } else {
      const raw = formData.get(def.key);
      if (raw === null) continue;
      const result = validateSetting(def, String(raw));
      if (!result.ok) {
        errors.push(result.error);
        continue;
      }
      next = result.value;
    }
    changes.push({ key: def.key, value: next, before, asDefault: intent === "default" });
  }

  if (errors.length === 0) {
    const finalValue = (key: string, factory: string) => changes.find((c) => c.key === key)?.value ?? stored.get(key)?.value ?? factory;
    const rangeError = checkAccuracyRange(
      Number(finalValue("alerts.threshold", "90")),
      Number(finalValue("alerts.maxAccuracy", "100")),
    );
    if (rangeError) errors.push(rangeError);
  }

  if (errors.length > 0) redirect(`/admin/settings?error=${encodeURIComponent(errors.join(" | "))}`);

  for (const c of changes) {
    const row = stored.get(c.key);
    if (c.value !== c.before || c.asDefault) {
      await saveSetting(c.key, c.value, actor.email, c.asDefault ? c.value : undefined);
    }
    if (c.value !== c.before) await writeAudit(actor.email, "setting_change", c.key, `${c.before} -> ${c.value}`);
    else if (c.asDefault && row?.adminDefault !== c.value) await writeAudit(actor.email, "setting_default", c.key, c.value);
  }
  revalidatePath("/", "layout");
  redirect(`/admin/settings?saved=${intent}`);
}
