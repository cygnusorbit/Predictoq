"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { activateAsset, deactivateAssets, saveAsset } from "@/lib/brand";
import { inspectImage, isAssetKind } from "@/lib/brandAsset";
import { deleteSetting, getSettingValues, saveSetting } from "@/lib/settings";
import { findDef, validateSetting } from "@/lib/settingsDefs";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { colorIssues, colorKey, COLOR_TOKENS, DEFAULT_PRIMARY, deriveHover, type ColorSet, type Mode } from "@/lib/theme";

function back(query: string): never {
  revalidatePath("/", "layout");
  redirect(`/admin/settings/theme?${query}`);
}

async function msg(key: string, fallback: string): Promise<string> {
  return tr(await getT(), `admin.theme.err.${key}`, fallback);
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
  // Colors: every field is checked, then each mode's whole set is checked for readability.
  const colors: Record<Mode, ColorSet> = { dark: {}, light: {} };
  const colorKeys = new Set<string>();
  for (const m of ["dark", "light"] as const) {
    for (const c of COLOR_TOKENS) {
      const key = colorKey(m, c.name);
      colorKeys.add(key);
      const def = findDef(key);
      if (!def) continue;
      const raw = formData.get(key);
      const result = validateSetting(def, raw === null ? (current[key] ?? def.factory) : String(raw));
      if (!result.ok) fail(result.error);
      next[key] = result.value;
      colors[m][c.name] = result.value;
    }
  }
  const issues = (["dark", "light"] as const).flatMap((m) => colorIssues(m, colors[m], next["theme.primary"] ?? ""));
  if (issues.length > 0) fail(issues.join(" "));
  for (const [key, value] of Object.entries(next)) {
    const factory = findDef(key)?.factory;
    // A primary-button hover equal to what the saved primary gives is not stored: it keeps following the primary.
    const mode = key.startsWith("theme.dark.") ? "dark" : key.startsWith("theme.light.") ? "light" : null;
    const followsPrimary =
      mode !== null && key === colorKey(mode, "primaryHover") && next["theme.primary"] !== undefined && next["theme.primary"] !== DEFAULT_PRIMARY && value === deriveHover(next["theme.primary"], mode);
    if (followsPrimary) {
      if (current[key] !== factory) {
        await deleteSetting(key);
        await writeAudit(actor.email, "theme_change", key, `${current[key] ?? ""} -> follows primary`);
      }
      continue;
    }
    if (current[key] === value) continue;
    // A color set back to its built-in value drops the saved override, so later built-in changes still apply.
    if (colorKeys.has(key) && value === factory) await deleteSetting(key);
    else await saveSetting(key, value, actor.email);
    await writeAudit(actor.email, "theme_change", key, `${current[key] ?? ""} -> ${value}`);
  }
  back("saved=theme");
}

export async function uploadBrand(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const kind = String(formData.get("kind") ?? "");
  if (!isAssetKind(kind)) fail(await msg("kind", "Choose logo or icon."));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) fail(await msg("file", "Choose a file to upload."));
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
  if (!isAssetKind(kind) || !Number.isInteger(id)) fail(await msg("versionBad", "That version is not valid."));
  if (!(await activateAsset(kind, id))) fail(await msg("versionMissing", "That version was not found."));
  await writeAudit(actor.email, "brand_activate", kind, `version ${id}`);
  back(`saved=${kind}`);
}

export async function removeBrand(formData: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const kind = String(formData.get("kind") ?? "");
  if (!isAssetKind(kind)) fail(await msg("kind", "Choose logo or icon."));
  await deactivateAssets(kind);
  await writeAudit(actor.email, "brand_remove", kind);
  back(`saved=${kind}`);
}
