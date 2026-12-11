import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { myNumbers } from "@/lib/db/schema";
import { toDbTime } from "@/lib/time";
import { parseList } from "./rules";

/** The account's copy of one list; empty when there is none yet. */
export async function readList(userId: number, key: string): Promise<string[]> {
  const [row] = await getDb().select({ items: myNumbers.items }).from(myNumbers).where(and(eq(myNumbers.userId, userId), eq(myNumbers.listKey, key))).limit(1);
  return parseList(row?.items);
}

/** Replaces the account's copy of one list (already cleaned by the caller). */
export async function writeList(userId: number, key: string, items: string[]): Promise<void> {
  const now = toDbTime(new Date().toISOString());
  const value = JSON.stringify(items);
  await getDb().insert(myNumbers).values({ userId, listKey: key, items: value, updatedAt: now }).onDuplicateKeyUpdate({ set: { items: value, updatedAt: now } });
}

/** Every list of one person, for My Dashboard. */
export async function readAllLists(userId: number): Promise<{ key: string; items: string[] }[]> {
  const rows = await getDb().select({ key: myNumbers.listKey, items: myNumbers.items }).from(myNumbers).where(eq(myNumbers.userId, userId));
  return rows.map((r) => ({ key: r.key, items: parseList(r.items) })).filter((r) => r.items.length > 0);
}
