"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { tr } from "@/lib/adminT";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { ARCHIVE_GAMES, archiveSettingKey } from "@/lib/lottery/countries";
import { getStoredSettings, saveSetting } from "@/lib/settings";
import { findDef, validateSetting } from "@/lib/settingsDefs";
import { defLabel } from "@/lib/settingsText";
import { getT } from "@/lib/t";

/** Saves the third-party archive switches (Settings > Lottery > Lottery data). Only the archive keys are read from the form; each change is audited. */
export async function saveArchiveSwitches(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const stored = await getStoredSettings();
  const errors: string[] = [];
  const changes: { key: string; before: string; value: string }[] = [];

  for (const code of ARCHIVE_GAMES) {
    const key = archiveSettingKey(code);
    const def = findDef(key);
    if (!def) throw new Error(`Missing setting definition: ${key}`);
    const raw = formData.get(key);
    if (raw === null) continue;
    const result = validateSetting(def, String(raw));
    if (!result.ok) {
      errors.push(tr(t, `admin.settings.err.${result.code ?? "invalid"}`, result.error, { label: defLabel(t, def), ...result.args }));
      continue;
    }
    const before = stored.get(key)?.value ?? def.factory;
    if (result.value !== before) changes.push({ key, before, value: result.value });
  }

  if (errors.length > 0) redirect(`/admin/settings/lottery-data?archiveError=${encodeURIComponent(errors.join(" | "))}#archive`);

  for (const c of changes) {
    await saveSetting(c.key, c.value, actor.email);
    await writeAudit(actor.email, "setting_change", c.key, `${c.before} -> ${c.value}`);
  }
  revalidatePath("/", "layout");
  redirect(`/admin/settings/lottery-data?archiveSaved=${changes.length}#archive`);
}
