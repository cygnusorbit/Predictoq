"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { activateAsset, deactivateAssets, saveAsset } from "@/lib/brand";
import { inspectImage, isAssetKind } from "@/lib/brandAsset";
import { getSettingValues, saveSetting } from "@/lib/settings";
import { findDef, validateSetting } from "@/lib/settingsDefs";
import { checkPrimary, type Mode } from "@/lib/theme";

function back(query: string): never {
  revalidatePath("/", "layout");
  redirect(`/admin/theme?${query}`);
}

function fail(message: string): never {
  back(`error=${encodeURIComponent(message)}`);
}

export async function saveTheme(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const current = await getSettingValues();
  const next: Record<string, string> = {};
  for (const key of ["theme.appName", "theme.primary", "theme.mode"]) {
    const def = findDef(key);
    if (!def) continue;
    const result = validateSetting(def, String(formData.get(key) ?? ""));
    if (!result.ok) fail(result.error);
    next[key] = result.value;
  }
  const mode: Mode = next["theme.mode"] === "light" ? "light" : "dark";
  const check = checkPrimary(next["theme.primary"] ?? "", mode);
  if (!check.ok) fail(check.error);
  for (const [key, value] of Object.entries(next)) {
    if (current[key] === value) continue;
    await saveSetting(key, value, actor.email);
    await writeAudit(actor.email, "theme_change", key, `${current[key] ?? ""} -> ${value}`);
  }
  back("saved=theme");
}

export async function uploadBrand(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const kind = String(formData.get("kind") ?? "");
  if (!isAssetKind(kind)) fail("Choose logo or icon.");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) fail("Choose a file to upload.");
  const maxKb = Number((await getSettingValues())["theme.logoMaxKb"] ?? "200");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = inspectImage(kind, bytes, maxKb * 1024);
  if (!result.ok) fail(result.error);
  await saveAsset(kind, result.mime, bytes, actor.email);
  await writeAudit(actor.email, "brand_upload", kind, `${result.mime} ${bytes.length} bytes`);
  back(`saved=${kind}`);
}

export async function useVersion(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const kind = String(formData.get("kind") ?? "");
  const id = Number(formData.get("id"));
  if (!isAssetKind(kind) || !Number.isInteger(id)) fail("That version is not valid.");
  if (!(await activateAsset(kind, id))) fail("That version was not found.");
  await writeAudit(actor.email, "brand_activate", kind, `version ${id}`);
  back(`saved=${kind}`);
}

export async function removeBrand(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const kind = String(formData.get("kind") ?? "");
  if (!isAssetKind(kind)) fail("Choose logo or icon.");
  await deactivateAssets(kind);
  await writeAudit(actor.email, "brand_remove", kind);
  back(`saved=${kind}`);
}
