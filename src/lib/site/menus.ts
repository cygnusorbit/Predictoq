import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { menuItems } from "@/lib/db/schema";
import type { MenuInput, MenuLocation, MenuRow } from "@/lib/site/menuRules";
import { toDbTime } from "@/lib/time";

const nowDb = (): string => toDbTime(new Date().toISOString());

/** Items of one menu in order. Returns [] if the table cannot be read (for example before the migration ran). */
export async function listMenu(location: MenuLocation): Promise<MenuRow[]> {
  try {
    return await getDb().select().from(menuItems).where(eq(menuItems.location, location)).orderBy(asc(menuItems.position), asc(menuItems.id));
  } catch {
    return [];
  }
}

export async function countMenu(location: MenuLocation): Promise<number> {
  const [row] = await getDb().select({ n: sql<number>`count(*)` }).from(menuItems).where(eq(menuItems.location, location));
  return Number(row?.n ?? 0);
}

export async function addMenuItem(location: MenuLocation, v: MenuInput, actorId: number): Promise<void> {
  const [last] = await getDb().select({ p: sql<number>`coalesce(max(${menuItems.position}), 0)` }).from(menuItems).where(eq(menuItems.location, location));
  await getDb().insert(menuItems).values({ location, position: Number(last?.p ?? 0) + 1, ...v, updatedAt: nowDb(), updatedBy: actorId });
}

export async function updateMenuItem(id: number, v: MenuInput, actorId: number): Promise<boolean> {
  const [res] = await getDb().update(menuItems).set({ ...v, updatedAt: nowDb(), updatedBy: actorId }).where(eq(menuItems.id, id));
  return res.affectedRows > 0;
}

export async function deleteMenuItem(id: number): Promise<MenuRow | null> {
  const [row] = await getDb().select().from(menuItems).where(eq(menuItems.id, id)).limit(1);
  if (!row) return null;
  await getDb().delete(menuItems).where(eq(menuItems.id, id));
  return row;
}

/** Swaps an item with its neighbour above or below. */
export async function moveMenuItem(id: number, direction: "up" | "down", actorId: number): Promise<void> {
  const db = getDb();
  const [row] = await db.select().from(menuItems).where(eq(menuItems.id, id)).limit(1);
  if (!row) return;
  const list = await db.select().from(menuItems).where(eq(menuItems.location, row.location)).orderBy(asc(menuItems.position), asc(menuItems.id));
  const i = list.findIndex((r) => r.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  const other = list[j];
  if (i < 0 || !other) return;
  // Renumber the whole list first, so equal positions can never block a swap.
  const order = list.map((r) => r.id);
  [order[i], order[j]] = [order[j]!, order[i]!];
  for (const [k, rid] of order.entries()) await db.update(menuItems).set({ position: k + 1, ...(rid === id ? { updatedAt: nowDb(), updatedBy: actorId } : {}) }).where(and(eq(menuItems.id, rid), eq(menuItems.location, row.location)));
}

/** Copies the built-in menu into the table, so the admin can start editing from it. */
export async function seedMenu(location: MenuLocation, items: MenuInput[], actorId: number): Promise<void> {
  if ((await countMenu(location)) > 0) return;
  const now = nowDb();
  if (items.length > 0) await getDb().insert(menuItems).values(items.map((v, i) => ({ location, position: i + 1, ...v, updatedAt: now, updatedBy: actorId })));
}
