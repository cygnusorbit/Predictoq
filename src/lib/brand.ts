import { cache } from "react";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { brandAssets } from "@/lib/db/schema";
import { getSettingValues, getStoredSettings } from "@/lib/settings";
import { checkPrimary, type Mode } from "@/lib/theme";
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
  const check = savedPrimary ? checkPrimary(savedPrimary, mode) : null;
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
