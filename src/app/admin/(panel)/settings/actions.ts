"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { tr } from "@/lib/adminT";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { getStoredSettings, saveSetting } from "@/lib/settings";
import { categoryOf, checkAccuracyRange, groupSlug, HIDDEN_GROUPS, isSettingCategory, SETTING_DEFS, validateSetting } from "@/lib/settingsDefs";
import { defLabel } from "@/lib/settingsText";
import { getT } from "@/lib/t";

export async function saveSettings(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const intent = String(formData.get("intent") ?? "save");
  const wanted = String(formData.get("tab") ?? "");
  const tab = isSettingCategory(wanted) ? wanted : "";
  const wantedSection = String(formData.get("section") ?? "");
  const section = tab && SETTING_DEFS.some((d) => !HIDDEN_GROUPS.includes(d.group) && categoryOf(d.group) === tab && groupSlug(d.group) === wantedSection) ? wantedSection : "";
  const tabQuery = tab ? `&tab=${tab}${section ? `&section=${section}` : ""}` : "";
  const stored = await getStoredSettings();
  const errors: string[] = [];
  const changes: { key: string; value: string; before: string; asDefault: boolean }[] = [];

  for (const def of SETTING_DEFS) {
    if (HIDDEN_GROUPS.includes(def.group)) continue;
    // Reset only touches the open section; saving only touches the fields that were sent.
    if (intent === "reset" && tab && (categoryOf(def.group) !== tab || (section && groupSlug(def.group) !== section))) continue;
    const before = stored.get(def.key)?.value ?? def.factory;
    let next: string;
    if (intent === "reset") {
      next = stored.get(def.key)?.adminDefault ?? def.factory;
    } else {
      const raw = formData.get(def.key);
      if (raw === null) continue;
      const result = validateSetting(def, String(raw));
      if (!result.ok) {
        errors.push(tr(t, `admin.settings.err.${result.code ?? "invalid"}`, result.error, { label: defLabel(t, def), ...result.args }));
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
    if (rangeError) {
      const min = Number(finalValue("alerts.threshold", "90"));
      const max = Number(finalValue("alerts.maxAccuracy", "100"));
      errors.push(
        Number.isFinite(min) && Number.isFinite(max)
          ? tr(t, "admin.settings.err.rangeOrder", rangeError, { min, max })
          : tr(t, "admin.settings.err.rangeNumbers", rangeError),
      );
    }
  }

  if (errors.length > 0) redirect(`/admin/settings?error=${encodeURIComponent(errors.join(" | "))}${tabQuery}`);

  for (const c of changes) {
    const row = stored.get(c.key);
    if (c.value !== c.before || c.asDefault) {
      await saveSetting(c.key, c.value, actor.email, c.asDefault ? c.value : undefined);
    }
    if (c.value !== c.before) await writeAudit(actor.email, "setting_change", c.key, `${c.before} -> ${c.value}`);
    else if (c.asDefault && row?.adminDefault !== c.value) await writeAudit(actor.email, "setting_default", c.key, c.value);
  }
  revalidatePath("/", "layout");
  redirect(`/admin/settings?saved=${intent}${tabQuery}`);
}
