"use server";

import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { requirePermission } from "@/lib/auth/current";
import { inspectImage } from "@/lib/brandAsset";
import { addMedia, deleteMedia, mediaName, mediaPath, setMediaAlt } from "@/lib/media/store";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

function back(kind: "saved" | "error", text: string): never {
  redirect(`/admin/settings/media?${kind}=${encodeURIComponent(text)}`);
}

/** Upload (permission pages.edit). The file is checked by its content: PNG, JPEG or a safe SVG, within the size limit. */
export async function uploadMediaAction(fd: FormData): Promise<void> {
  const user = await requirePermission("pages.edit");
  const t = await getT();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("error", tr(t, "admin.media.noFile", "Choose a picture to upload."));
  const maxKb = Number((await getSettingValues())["media.maxKb"]) || 1024;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = inspectImage("media", bytes, maxKb * 1024);
  if (!result.ok) back("error", result.error);
  const name = mediaName(file.name);
  const alt = String(fd.get("alt") ?? "").trim();
  const id = await addMedia({ name, alt, mime: result.mime, bytes, width: result.width, height: result.height, actor: user.email });
  await writeAudit(user.email, "media_upload", mediaPath(id), `${name}, ${result.mime}, ${bytes.length} bytes`);
  back("saved", tr(t, "admin.media.uploaded", "Uploaded. Use the address {path} in an Image or Gallery widget.", { path: mediaPath(id) }));
}

/** Saves the default description (alt text) shown next to a picture. Permission pages.edit. */
export async function mediaAltAction(fd: FormData): Promise<void> {
  const user = await requirePermission("pages.edit");
  const t = await getT();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) back("error", tr(t, "admin.media.bad", "That picture was not found."));
  await setMediaAlt(id, String(fd.get("alt") ?? "").trim());
  await writeAudit(user.email, "media_alt", mediaPath(id));
  back("saved", tr(t, "admin.media.altSaved", "Description saved."));
}

/** Deletes a picture for good (permission pages.publish), after the confirm step that lists where it is used. */
export async function deleteMediaAction(fd: FormData): Promise<void> {
  const user = await requirePermission("pages.publish");
  const t = await getT();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id <= 0) back("error", tr(t, "admin.media.bad", "That picture was not found."));
  await deleteMedia(id);
  await writeAudit(user.email, "media_delete", mediaPath(id));
  back("saved", tr(t, "admin.media.deleted", "Picture deleted."));
}
