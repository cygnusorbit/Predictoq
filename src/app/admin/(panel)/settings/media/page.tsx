import Link from "next/link";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { listMedia, mediaPath, mediaUsedBy } from "@/lib/media/store";
import { getSettingValues } from "@/lib/settings";
import { fromDbTime } from "@/lib/time";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { CopyAddress } from "./CopyAddress";
import { deleteMediaAction, mediaAltAction, uploadMediaAction } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string; confirm?: string }> };

const kb = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Settings > Website > Media (Phase B6): pictures for builder pages, served at /media/<number>. */
export default async function MediaPage({ searchParams }: Props) {
  const user = await requirePermission("pages.view");
  const [t, sp, items, s] = await Promise.all([getT(), searchParams, listMedia(), getSettingValues()]);
  const canEdit = can(user.role, "pages.edit");
  const canDelete = can(user.role, "pages.publish");
  const confirmId = Number(sp.confirm);
  const confirming = canDelete && Number.isInteger(confirmId) ? items.find((i) => i.id === confirmId) : undefined;
  const usedBy = confirming ? await mediaUsedBy(confirming.id) : [];
  return (
    <div className="stack">
      <h2>{tr(t, "admin.media.title", "Media")}</h2>
      <p className="muted">{tr(t, "admin.media.intro", "Pictures for pages and blog posts. Copy a picture's address into an Image or Gallery widget.")}</p>
      {sp.saved ? <div className="notice good" role="status">{sp.saved}</div> : null}
      {sp.error ? <div className="notice bad" role="alert">{sp.error}</div> : null}
      {confirming ? (
        <section className="panel stack" role="alertdialog" aria-labelledby="confirm-title">
          <h3 id="confirm-title">{tr(t, "admin.media.confirmTitle", "Delete \"{name}\"?", { name: confirming.name })}</h3>
          {usedBy.length > 0 ? (
            <div className="notice warn" role="status">{tr(t, "admin.media.usedBy", "Used on: {pages}. Those pages will show no picture there.", { pages: usedBy.join(", ") })}</div>
          ) : (
            <p className="muted">{tr(t, "admin.media.notUsed", "No page uses it.")}</p>
          )}
          <p className="muted">{tr(t, "admin.media.forever", "This cannot be undone.")}</p>
          <div className="row">
            <form action={deleteMediaAction}>
              <input type="hidden" name="id" value={confirming.id} />
              <button type="submit" className="btn danger">{tr(t, "admin.media.deleteNow", "Delete the picture")}</button>
            </form>
            <Link href="/admin/settings/media" className="btn">{tr(t, "admin.media.keep", "Keep it")}</Link>
          </div>
        </section>
      ) : null}
      {canEdit ? (
        <form action={uploadMediaAction} className="panel stack">
          <h3>{tr(t, "admin.media.upload", "Upload a picture")}</h3>
          <div className="field">
            <label htmlFor="media-file">{tr(t, "admin.media.file", "Picture (PNG, JPEG or SVG, up to {kb} KB)", { kb: Number(s["media.maxKb"]) || 1024 })}</label>
            <div className="row">
              <input id="media-file" className="input" type="file" name="file" accept="image/png,image/jpeg,image/svg+xml" required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="media-alt">{tr(t, "admin.media.alt", "Description for screen readers (alt text)")}</label>
            <input id="media-alt" className="input" type="text" name="alt" maxLength={300} />
          </div>
          <div><button type="submit" className="btn primary">{tr(t, "admin.media.uploadButton", "Upload")}</button></div>
        </form>
      ) : null}
      {items.length === 0 ? <div className="panel empty">{tr(t, "admin.media.empty", "No pictures yet.")}</div> : null}
      <div className="medialist">
        {items.map((m) => (
          <figure key={m.id} className="panel stack mediacard">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, already sized */}
            <img src={mediaPath(m.id)} alt={m.alt} loading="lazy" width={m.width ?? undefined} height={m.height ?? undefined} />
            <figcaption className="stack">
              <strong className="mediacard-name">{m.name}</strong>
              <span className="muted pb-small">
                {m.width && m.height ? `${m.width}×${m.height} · ` : ""}{kb(m.bytes)} · {fromDbTime(m.createdAt).slice(0, 10)}
              </span>
              <CopyAddress path={mediaPath(m.id)} label={tr(t, "admin.media.copy", "Copy address")} done={tr(t, "admin.media.copied", "Copied")} />
              {canEdit ? (
                <form action={mediaAltAction} className="row">
                  <input type="hidden" name="id" value={m.id} />
                  <input type="text" name="alt" defaultValue={m.alt} maxLength={300} aria-label={tr(t, "admin.media.alt", "Description for screen readers (alt text)")} className="input grow" />
                  <button type="submit" className="btn">{tr(t, "admin.media.saveAlt", "Save")}</button>
                </form>
              ) : null}
              {canDelete ? <Link href={`/admin/settings/media?confirm=${m.id}`} className="btn danger">{tr(t, "admin.media.delete", "Delete")}</Link> : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
