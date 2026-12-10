import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { tickerNotes } from "@/lib/db/schema";
import { toDbTime } from "@/lib/time";
import type { NoteInput, NoteRow } from "@/lib/tickerNotes";

/** Every note in admin order. Empty if the table is missing or the database is down, so the site falls back to its built-in tips. */
export async function listNotes(): Promise<NoteRow[]> {
  try {
    return await getDb()
      .select({
        id: tickerNotes.id,
        kind: tickerNotes.kind,
        textEn: tickerNotes.textEn,
        textTh: tickerNotes.textTh,
        enabled: tickerNotes.enabled,
        requires: tickerNotes.requires,
        startsOn: tickerNotes.startsOn,
        endsOn: tickerNotes.endsOn,
        sortOrder: tickerNotes.sortOrder,
      })
      .from(tickerNotes)
      .orderBy(asc(tickerNotes.sortOrder), asc(tickerNotes.id));
  } catch {
    return [];
  }
}

const stamp = (actor: string) => ({ updatedAt: toDbTime(new Date().toISOString()), updatedBy: actor });
const fields = (v: NoteInput) => ({ kind: v.kind, textEn: v.textEn, textTh: v.textTh, enabled: v.enabled ? 1 : 0, requires: v.requires, startsOn: v.startsOn, endsOn: v.endsOn });

async function nextOrder(): Promise<number> {
  const [last] = await getDb().select({ o: tickerNotes.sortOrder }).from(tickerNotes).orderBy(desc(tickerNotes.sortOrder)).limit(1);
  return (last?.o ?? 0) + 1;
}

export async function createNote(v: NoteInput, actor: string): Promise<number> {
  const db = getDb();
  const [res] = await db.insert(tickerNotes).values({ ...fields(v), sortOrder: await nextOrder(), ...stamp(actor) });
  return res.insertId;
}

export async function createNotes(list: NoteInput[], actor: string): Promise<void> {
  for (const v of list) await createNote(v, actor);
}

export async function updateNote(id: number, v: NoteInput, actor: string): Promise<void> {
  await getDb().update(tickerNotes).set({ ...fields(v), ...stamp(actor) }).where(eq(tickerNotes.id, id));
}

export async function deleteNote(id: number): Promise<void> {
  await getDb().delete(tickerNotes).where(eq(tickerNotes.id, id));
}

/** Swap places with the neighbour above or below. Re-numbers the whole list so equal orders cannot stick. */
export async function moveNote(id: number, direction: "up" | "down", actor: string): Promise<void> {
  const rows = await listNotes();
  const i = rows.findIndex((r) => r.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const order = rows.map((r) => r.id);
  [order[i], order[j]] = [order[j]!, order[i]!];
  const db = getDb();
  for (const [n, noteId] of order.entries()) await db.update(tickerNotes).set({ sortOrder: n + 1, ...stamp(actor) }).where(eq(tickerNotes.id, noteId));
}
