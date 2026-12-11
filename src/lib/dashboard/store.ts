import { and, asc, count, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { dashboardLayouts, favorites } from "@/lib/db/schema";
import { toDbTime } from "@/lib/time";
import { cleanLayout, parseLayout, type FavoriteKind, type LayoutEntry } from "./rules";

export type Favorite = { kind: FavoriteKind; ref: string };

/** The person's stars, oldest first (the order they were added). */
export async function listFavorites(userId: number): Promise<Favorite[]> {
  const rows = await getDb().select({ kind: favorites.kind, ref: favorites.ref }).from(favorites).where(eq(favorites.userId, userId)).orderBy(asc(favorites.position), asc(favorites.id));
  return rows.filter((r): r is Favorite => r.kind === "series" || r.kind === "lottery");
}

/** Adds or removes one star. A new star is refused when the person already has `max`. */
export async function toggleFavorite(userId: number, kind: FavoriteKind, ref: string, max: number): Promise<{ on: boolean; full: boolean }> {
  const db = getDb();
  const where = and(eq(favorites.userId, userId), eq(favorites.kind, kind), eq(favorites.ref, ref));
  const [found] = await db.select({ id: favorites.id }).from(favorites).where(where).limit(1);
  if (found) {
    await db.delete(favorites).where(eq(favorites.id, found.id));
    return { on: false, full: false };
  }
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(favorites).where(eq(favorites.userId, userId));
  if (n >= max) return { on: false, full: true };
  // A double click can race: the unique key keeps one row, and the star simply stays on.
  await db.insert(favorites).values({ userId, kind, ref, position: n, createdAt: toDbTime(new Date().toISOString()) }).onDuplicateKeyUpdate({ set: { ref } });
  return { on: true, full: false };
}

export async function getLayout(userId: number): Promise<LayoutEntry[]> {
  const [row] = await getDb().select({ layout: dashboardLayouts.layout }).from(dashboardLayouts).where(eq(dashboardLayouts.userId, userId)).limit(1);
  return parseLayout(row?.layout);
}

export async function saveLayout(userId: number, layout: LayoutEntry[]): Promise<void> {
  const json = JSON.stringify(cleanLayout(layout));
  const now = toDbTime(new Date().toISOString());
  await getDb().insert(dashboardLayouts).values({ userId, layout: json, updatedAt: now }).onDuplicateKeyUpdate({ set: { layout: json, updatedAt: now } });
}

/** "Reset my dashboard": back to the default layout. Stars are kept. */
export async function resetLayout(userId: number): Promise<void> {
  await getDb().delete(dashboardLayouts).where(eq(dashboardLayouts.userId, userId));
}
