import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { SETTING_DEFS } from "@/lib/settingsDefs";
import { toDbTime } from "@/lib/time";

export type StoredSetting = { value: string; adminDefault: string | null };

/** Saved rows by key. Falls back to an empty map if the database is not reachable. */
export async function getStoredSettings(): Promise<Map<string, StoredSetting>> {
  const map = new Map<string, StoredSetting>();
  try {
    const rows = await getDb().select().from(settings);
    for (const r of rows) map.set(r.settingKey, { value: r.value, adminDefault: r.adminDefault });
  } catch {
    // Table missing or database down: factory defaults apply.
  }
  return map;
}

/** Effective value of every setting: saved value, else factory default. */
export const getSettingValues = cache(async (): Promise<Record<string, string>> => {
  const stored = await getStoredSettings();
  const out: Record<string, string> = {};
  for (const def of SETTING_DEFS) out[def.key] = stored.get(def.key)?.value ?? def.factory;
  return out;
});

export async function saveSetting(key: string, value: string, actor: string, adminDefault?: string | null): Promise<void> {
  const now = toDbTime(new Date().toISOString());
  const base = { value, updatedAt: now, updatedBy: actor };
  const set = adminDefault === undefined ? base : { ...base, adminDefault };
  await getDb()
    .insert(settings)
    .values({ settingKey: key, ...set })
    .onDuplicateKeyUpdate({ set });
}

export async function deleteSetting(key: string): Promise<void> {
  await getDb().delete(settings).where(eq(settings.settingKey, key));
}
