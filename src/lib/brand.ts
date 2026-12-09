import { cache } from "react";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { brandAssets } from "@/lib/db/schema";
import { getSettingValues, getStoredSettings } from "@/lib/settings";
import { checkPrimary, colorIssues, colorKey, COLOR_TOKENS, DEFAULT_PRIMARY, defaultColors, deriveHover, isHexColor, MODE_BG, themeCss, type ColorSet, type Mode } from "@/lib/theme";
import { typographyCss } from "@/lib/typography";
import { toDbTime } from "@/lib/time";
import type { AssetKind } from "@/lib/brandAsset";

export type Brand = {
  appName: string;
  mode: Mode;
  /** Only set when the admin saved a primary color. Otherwise the theme file's own color applies. */
  primary: string | null;
  primaryText: string | null;
  logoId: number | null;
  iconId: number | null;
  /** CSS for saved color overrides. Empty when nothing was changed. */
  css: string;
};

async function activeId(kind: AssetKind): Promise<number | null> {
  const [row] = await getDb()
    .select({ id: brandAssets.id })
    .from(brandAssets)
    .where(and(eq(brandAssets.kind, kind), eq(brandAssets.isActive, 1)))
    .orderBy(desc(brandAssets.id))
    .limit(1);
  return row?.id ?? null;
}

export const getBrand = cache(async (): Promise<Brand> => {
  const [values, stored] = await Promise.all([getSettingValues(), getStoredSettings()]);
  const mode: Mode = values["theme.mode"] === "light" ? "light" : "dark";
  const savedPrimary = stored.get("theme.primary")?.value ?? null;
  const bgNow = stored.get(colorKey(mode, "bg"))?.value;
  const check = savedPrimary ? checkPrimary(savedPrimary, mode, bgNow && isHexColor(bgNow) ? bgNow : MODE_BG[mode]) : null;
  // Saved colors are applied per mode, and only when that mode's whole set is still readable.
  const overrides: Record<Mode, ColorSet> = { dark: {}, light: {} };
  for (const m of ["dark", "light"] as const) {
    const saved: ColorSet = {};
    for (const c of COLOR_TOKENS) {
      const v = stored.get(colorKey(m, c.name))?.value;
      if (v !== undefined && isHexColor(v)) saved[c.name] = v;
    }
    const primaryNow = values["theme.primary"] ?? DEFAULT_PRIMARY;
    // With no saved hover color, primary buttons follow the saved primary color.
    const followed: ColorSet = savedPrimary && check?.ok && saved.primaryHover === undefined ? { ...saved, primaryHover: deriveHover(savedPrimary, m) } : saved;
    if (colorIssues(m, { ...defaultColors(m), ...followed }, primaryNow).length === 0) overrides[m] = followed;
    else if (colorIssues(m, { ...defaultColors(m), ...saved }, primaryNow).length === 0) overrides[m] = saved;
  }
  let logoId: number | null = null;
  let iconId: number | null = null;
  try {
    [logoId, iconId] = await Promise.all([activeId("logo"), activeId("icon")]);
  } catch {
    // Table missing or database down: show the text wordmark.
  }
  return {
    appName: values["theme.appName"] ?? "Predictoq",
    mode,
    primary: check?.ok ? savedPrimary : null,
    primaryText: check?.ok ? check.textCss : null,
    logoId,
    iconId,
    css: [themeCss(overrides), typographyCss(values)].filter(Boolean).join("\n"),
  };
});

export type AssetRow = typeof brandAssets.$inferSelect;

export async function listAssets(kind: AssetKind): Promise<Omit<AssetRow, "dataBase64">[]> {
  return getDb()
    .select({ id: brandAssets.id, kind: brandAssets.kind, mime: brandAssets.mime, bytes: brandAssets.bytes, isActive: brandAssets.isActive, createdAt: brandAssets.createdAt, createdBy: brandAssets.createdBy })
    .from(brandAssets)
    .where(eq(brandAssets.kind, kind))
    .orderBy(desc(brandAssets.id))
    .limit(10)
    .catch((): Omit<AssetRow, "dataBase64">[] => []);
}

export async function getAsset(kind: AssetKind, id?: number): Promise<{ mime: string; data: Buffer } | null> {
  const where = id === undefined ? and(eq(brandAssets.kind, kind), eq(brandAssets.isActive, 1)) : and(eq(brandAssets.kind, kind), eq(brandAssets.id, id));
  const [row] = await getDb().select().from(brandAssets).where(where).orderBy(desc(brandAssets.id)).limit(1);
  return row ? { mime: row.mime, data: Buffer.from(row.dataBase64, "base64") } : null;
}

export async function saveAsset(kind: AssetKind, mime: string, bytes: Uint8Array, actor: string): Promise<void> {
  const db = getDb();
  await db.update(brandAssets).set({ isActive: 0 }).where(eq(brandAssets.kind, kind));
  await db.insert(brandAssets).values({
    kind,
    mime,
    dataBase64: Buffer.from(bytes).toString("base64"),
    bytes: bytes.length,
    isActive: 1,
    createdAt: toDbTime(new Date().toISOString()),
    createdBy: actor,
  });
}

export async function activateAsset(kind: AssetKind, id: number): Promise<boolean> {
  const db = getDb();
  const [row] = await db.select({ id: brandAssets.id }).from(brandAssets).where(and(eq(brandAssets.kind, kind), eq(brandAssets.id, id))).limit(1);
  if (!row) return false;
  await db.update(brandAssets).set({ isActive: 0 }).where(eq(brandAssets.kind, kind));
  await db.update(brandAssets).set({ isActive: 1 }).where(eq(brandAssets.id, id));
  return true;
}

export async function deactivateAssets(kind: AssetKind): Promise<void> {
  await getDb().update(brandAssets).set({ isActive: 0 }).where(eq(brandAssets.kind, kind));
}
