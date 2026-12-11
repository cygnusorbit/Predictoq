import { desc, eq, like, or } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { media, pageDrafts, pages, pageVersions } from "@/lib/db/schema";
import { toDbTime } from "@/lib/time";

/** Settings > Website > Media (Phase B6): pictures stored in the database (shared hosting has no separate file store). */
export type MediaItem = { id: number; name: string; alt: string; mime: string; bytes: number; width: number | null; height: number | null; createdAt: string; createdBy: string };

export const mediaPath = (id: number): string => `/media/${id}`;

/** A clean display name: the file name without folders, control characters or extra spaces. */
export function mediaName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return (clean || "picture").slice(0, 120);
}

export async function listMedia(): Promise<MediaItem[]> {
  return getDb()
    .select({ id: media.id, name: media.name, alt: media.alt, mime: media.mime, bytes: media.bytes, width: media.width, height: media.height, createdAt: media.createdAt, createdBy: media.createdBy })
    .from(media)
    .orderBy(desc(media.id));
}

export async function getMediaFile(id: number): Promise<{ mime: string; data: Buffer } | null> {
  const [row] = await getDb().select({ mime: media.mime, data: media.dataBase64 }).from(media).where(eq(media.id, id)).limit(1);
  return row ? { mime: row.mime, data: Buffer.from(row.data, "base64") } : null;
}

export async function addMedia(input: { name: string; alt: string; mime: string; bytes: Uint8Array; width?: number; height?: number; actor: string }): Promise<number> {
  const [res] = await getDb()
    .insert(media)
    .values({
      name: input.name,
      alt: input.alt.slice(0, 300),
      mime: input.mime,
      dataBase64: Buffer.from(input.bytes).toString("base64"),
      bytes: input.bytes.length,
      width: input.width ?? null,
      height: input.height ?? null,
      createdAt: toDbTime(new Date().toISOString()),
      createdBy: input.actor,
    });
  return res.insertId;
}

export async function setMediaAlt(id: number, alt: string): Promise<void> {
  await getDb().update(media).set({ alt: alt.slice(0, 300) }).where(eq(media.id, id));
}

export async function deleteMedia(id: number): Promise<void> {
  await getDb().delete(media).where(eq(media.id, id));
}

/** Titles of pages whose draft or a published version uses the picture, so a delete can warn first. */
export async function mediaUsedBy(id: number): Promise<string[]> {
  const needle = `%"${mediaPath(id)}"%`;
  const db = getDb();
  const [d, v] = await Promise.all([
    db.select({ pageId: pageDrafts.pageId }).from(pageDrafts).where(like(pageDrafts.data, needle)),
    db.select({ pageId: pageVersions.pageId }).from(pageVersions).where(like(pageVersions.data, needle)),
  ]);
  const ids = [...new Set([...d, ...v].map((r) => r.pageId))];
  if (ids.length === 0) return [];
  const rows = await db.select({ title: pages.title }).from(pages).where(or(...ids.map((i) => eq(pages.id, i))));
  return rows.map((r) => r.title);
}
