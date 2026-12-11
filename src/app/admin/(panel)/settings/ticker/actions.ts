"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { tr } from "@/lib/adminT";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { getTranslator } from "@/lib/i18n";
import { getT, type T } from "@/lib/t";
import { validateNote, type NoteInput } from "@/lib/tickerNotes";
import { createNote, createNotes, deleteNote, moveNote, updateNote } from "@/lib/tickerNotesDb";
import { tickerTips } from "@/lib/tickerTips";

const saveFailed = (t: T): string => tr(t, "admin.ticker.saveFailed", "Could not save. If this keeps happening, run npm run migrate and try again.");

function back(kind: "saved" | "error", text: string): never {
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings/ticker");
  redirect(`/admin/settings/ticker?${kind}=${encodeURIComponent(text)}`);
}

const field = (fd: FormData, name: string): string => String(fd.get(name) ?? "");

function readNote(fd: FormData): NoteInput {
  const result = validateNote({
    kind: field(fd, "kind"),
    textEn: field(fd, "textEn"),
    textTh: field(fd, "textTh"),
    enabled: field(fd, "enabled"),
    requires: field(fd, "requires"),
    startsOn: field(fd, "startsOn"),
    endsOn: field(fd, "endsOn"),
  });
  if (!result.ok) back("error", result.error);
  return result.value;
}

function readId(fd: FormData, t: T): number {
  const id = Number(field(fd, "id"));
  if (!Number.isInteger(id) || id < 1) back("error", tr(t, "admin.ticker.unknownNote", "Unknown note."));
  return id;
}

export async function addNote(fd: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const value = readNote(fd);
  try {
    const id = await createNote(value, actor.email);
    await writeAudit(actor.email, "ticker_note_create", String(id), value.textEn.slice(0, 100));
  } catch {
    back("error", saveFailed(t));
  }
  back("saved", tr(t, "admin.ticker.added", "Note added."));
}

export async function saveNote(fd: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const id = readId(fd, t);
  const value = readNote(fd);
  try {
    await updateNote(id, value, actor.email);
    await writeAudit(actor.email, "ticker_note_update", String(id), value.textEn.slice(0, 100));
  } catch {
    back("error", saveFailed(t));
  }
  back("saved", tr(t, "admin.ticker.savedNote", "Note saved."));
}

export async function removeNote(fd: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const id = readId(fd, t);
  try {
    await deleteNote(id);
    await writeAudit(actor.email, "ticker_note_delete", String(id));
  } catch {
    back("error", saveFailed(t));
  }
  back("saved", tr(t, "admin.ticker.deleted", "Note deleted."));
}

export async function shiftNote(fd: FormData): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const id = readId(fd, t);
  const direction = field(fd, "direction") === "up" ? "up" : "down";
  try {
    await moveNote(id, direction, actor.email);
    await writeAudit(actor.email, "ticker_note_move", String(id), direction);
  } catch {
    back("error", saveFailed(t));
  }
  back("saved", tr(t, "admin.ticker.reordered", "Order changed."));
}

/** Copies the built-in tips into the table so the admin can edit them. */
export async function copyBuiltIn(): Promise<void> {
  const actor = await requirePermission("settings.edit");
  const t = await getT();
  const en = getTranslator("en");
  const th = getTranslator("th");
  const list: NoteInput[] = tickerTips({ lottery: true, malaysia: true }).map((tip) => ({
    kind: tip.kind,
    textEn: en(`app.ticker.tips.${tip.key}`),
    textTh: th(`app.ticker.tips.${tip.key}`),
    enabled: true,
    requires: tip.key === "malaysia" ? "malaysia" : tip.key === "lotterySearch" ? "lottery" : "",
    startsOn: null,
    endsOn: null,
  }));
  try {
    await createNotes(list, actor.email);
    await writeAudit(actor.email, "ticker_note_seed", "built-in", `${list.length} notes`);
  } catch {
    back("error", saveFailed(t));
  }
  back("saved", tr(t, "admin.ticker.copied", "Built-in tips copied. You can edit them now."));
}
