"use client";

// no-external.css is puck.css without its font download from cdn.puck.run: the editor uses the theme font and loads nothing from outside.
import "@puckeditor/core/no-external.css";
import { Puck, type Data } from "@puckeditor/core";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { PageData, PageStatus } from "@/lib/builder/pageData";
import { makeConfig, type SectionChoice } from "@/lib/builder/widgets";
import { cancelScheduleAction, checkPublishAction, keepLockAction, publishAction, restoreVersionAction, saveDraftAction, scheduleAction } from "../actions";

type Ui = Record<
  | "pages" | "statusDraft" | "statusPublished" | "statusChanged" | "unsaved" | "saved" | "published" | "restored" | "versions" | "preview" | "previewFirst"
  | "saveDraft" | "saving" | "publish" | "fromEnglish" | "language" | "desktop" | "tablet" | "phone" | "versionsTitle" | "versionsNone" | "versionLive"
  | "versionEarlier" | "restore" | "restoreConfirm" | "versionsKept" | "close" | "publishTitle" | "blockersTitle" | "wordingTitle" | "wordingHelp"
  | "wordingAccept" | "disclaimerOk" | "allClear" | "backToEditor" | "leaveWarning" | "readOnlyLocked" | "readOnlyRole"
  | "scheduledFor" | "scheduleLabel" | "scheduleButton" | "cancelSchedule" | "scheduledDone" | "scheduleCancelled" | "scheduleHelp",
  string
>;

type Props = {
  pageId: number;
  slug: string;
  /** "page", or "header" / "footer" for the site areas (no page of their own: back to Menus, no Preview). */
  kind: string;
  backLabel: string;
  title: string;
  lang: string;
  langs: { code: string; label: string }[];
  initialData: PageData;
  fromEnglish: boolean;
  status: PageStatus;
  readOnly: boolean;
  readOnlyText: string;
  canPublish: boolean;
  versions: { id: number; when: string; by: string; live: boolean }[];
  labels: Record<string, string>;
  sections: SectionChoice[];
  /** Scheduled publishing of this language's draft (UTC ISO time), or null. */
  schedule: { at: string; byName: string } | null;
  ui: Ui;
};

const LOCK_RENEW_MS = 60_000;

export function BuilderEditor(p: Props) {
  const { ui } = p;
  const config = useMemo(() => makeConfig((key, english) => p.labels[key] ?? english, p.kind, p.sections), [p.labels, p.kind, p.sections]);
  const [data, setData] = useState<PageData>(p.initialData);
  // A copied (not yet saved) language version counts as unsaved from the start.
  const savedJson = useRef(p.fromEnglish ? "" : JSON.stringify(p.initialData));
  const [dirty, setDirty] = useState(p.fromEnglish);
  const [status, setStatus] = useState<PageStatus>(p.status);
  const [msg, setMsg] = useState<{ good: boolean; text: string } | null>(p.fromEnglish ? { good: true, text: ui.fromEnglish } : null);
  const [pending, start] = useTransition();
  const [showVersions, setShowVersions] = useState(false);
  const [check, setCheck] = useState<{ blockers: string[]; wording: string[] } | null>(null);
  const [accept, setAccept] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  // The time picker shows the editor's own local time; the server receives and stores UTC.
  const [when, setWhen] = useState("");

  useEffect(() => {
    if (p.readOnly) return;
    const timer = window.setInterval(() => void keepLockAction(p.pageId), LOCK_RENEW_MS);
    return () => window.clearInterval(timer);
  }, [p.readOnly, p.pageId]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = ui.leaveWarning;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, ui.leaveWarning]);

  const onChange = (d: Data) => {
    const next = d as unknown as PageData;
    setData(next);
    setDirty(JSON.stringify(next) !== savedJson.current);
  };

  // The schedule belongs to the draft as loaded; the server drops it when a different draft is saved (store.saveDraft).
  const [sched, setSched] = useState(p.schedule);
  const scheduledJson = useRef(JSON.stringify(p.initialData));
  const afterSave = (json: string, s: PageStatus) => {
    savedJson.current = json;
    setDirty(false);
    setStatus(s);
    if (sched && json !== scheduledJson.current) setSched(null);
  };

  const save = () =>
    start(async () => {
      const json = JSON.stringify(data);
      const r = await saveDraftAction(p.pageId, p.lang, json);
      if (r.ok) {
        const dropped = sched !== null && json !== scheduledJson.current;
        afterSave(json, r.status);
        setMsg({ good: true, text: dropped ? `${ui.saved} ${ui.scheduleCancelled}` : ui.saved });
      } else setMsg({ good: false, text: r.error });
    });

  const openPublish = () =>
    start(async () => {
      const json = JSON.stringify(data);
      const r = await checkPublishAction(p.pageId, p.lang, json);
      if (!r.ok) {
        setMsg({ good: false, text: r.error });
        return;
      }
      afterSave(json, r.status);
      setCheck({ blockers: r.blockers, wording: r.wording });
      setAccept(false);
      dialog.current?.showModal();
    });

  const publish = () =>
    start(async () => {
      const r = await publishAction(p.pageId, p.lang, accept);
      if (!r.ok) {
        setMsg({ good: false, text: r.error });
        return;
      }
      dialog.current?.close();
      // Reload so the versions list and status come from the server.
      window.location.assign(`/admin/editor/${p.pageId}?lang=${p.lang}&done=published`);
    });

  const schedule = () =>
    start(async () => {
      const at = new Date(when);
      if (Number.isNaN(at.getTime())) return;
      const r = await scheduleAction(p.pageId, p.lang, at.toISOString(), accept);
      if (!r.ok) {
        setMsg({ good: false, text: r.error });
        return;
      }
      dialog.current?.close();
      window.location.assign(`/admin/editor/${p.pageId}?lang=${p.lang}&done=scheduled`);
    });

  const unschedule = () =>
    start(async () => {
      const r = await cancelScheduleAction(p.pageId, p.lang);
      if (!r.ok) setMsg({ good: false, text: r.error });
      else window.location.assign(`/admin/editor/${p.pageId}?lang=${p.lang}&done=unscheduled`);
    });

  const restore = (versionId: number) => {
    if (!window.confirm(ui.restoreConfirm)) return;
    start(async () => {
      const r = await restoreVersionAction(p.pageId, versionId);
      if (r.ok) {
        savedJson.current = JSON.stringify(data);
        setDirty(false);
        window.location.assign(`/admin/editor/${p.pageId}?lang=${p.lang}&done=restored`);
      } else setMsg({ good: false, text: r.error });
    });
  };

  // One-time notices after a reload (publish, restore).
  useEffect(() => {
    const done = new URLSearchParams(window.location.search).get("done");
    if (done === "published") setMsg({ good: true, text: ui.published });
    if (done === "restored") setMsg({ good: true, text: ui.restored });
    if (done === "scheduled") setMsg({ good: true, text: ui.scheduledDone });
    if (done === "unscheduled") setMsg({ good: true, text: ui.scheduleCancelled });
  }, [ui.published, ui.restored, ui.scheduledDone, ui.scheduleCancelled]);
  // Local time of the schedule, shown after the first render so the server and browser agree.
  const [scheduleText, setScheduleText] = useState("");
  useEffect(() => {
    setScheduleText(sched ? new Date(sched.at).toLocaleString() : "");
  }, [sched]);

  const statusBadge =
    status === "published" ? <span className="badge good">● {ui.statusPublished}</span> : status === "changed" ? <span className="badge warn">● {ui.statusChanged}</span> : <span className="badge">○ {ui.statusDraft}</span>;
  const canSend = !pending && (check?.blockers.length ?? 0) === 0 && ((check?.wording.length ?? 0) === 0 || accept);

  const bar = (
    <div className="ed-bar">
      <a className="btn" href={p.kind === "page" ? "/admin/settings/pages" : p.kind === "post" ? "/admin/settings/posts" : p.kind === "section" ? "/admin/settings/sections" : "/admin/settings/menus"}>← {p.backLabel}</a>
      <span className="ed-title">{p.title}</span>
      {statusBadge}
      {dirty ? <span className="badge warn">{ui.unsaved}</span> : null}
      {sched ? (
        <span className="badge info" title={sched.byName}>
          {ui.scheduledFor.replace("{when}", scheduleText || sched.at.slice(0, 16).replace("T", " ") + " UTC")}
        </span>
      ) : null}
      {sched && p.canPublish ? <button type="button" className="btn" onClick={unschedule} disabled={pending}>{ui.cancelSchedule}</button> : null}
      <span className="grow" />
      <nav className="langsw" aria-label={ui.language}>
        {p.langs.map((l) => (
          <a key={l.code} href={`/admin/editor/${p.pageId}?lang=${l.code}`} aria-current={l.code === p.lang ? "true" : undefined}>
            {l.label}
          </a>
        ))}
      </nav>
      <button type="button" className="btn" aria-expanded={showVersions} onClick={() => setShowVersions((v) => !v)}>{ui.versions}</button>
      {p.kind !== "page" && p.kind !== "post" ? null : dirty ? (
        <button type="button" className="btn" disabled title={ui.previewFirst}>{ui.preview}</button>
      ) : (
        <a className="btn" href={`${p.kind === "post" ? "/blog" : ""}/${p.slug}?preview=1&lang=${p.lang}`} target="_blank" rel="noopener">{ui.preview}</a>
      )}
      {p.readOnly ? null : (
        <button type="button" className="btn" onClick={save} disabled={pending}>{pending ? ui.saving : ui.saveDraft}</button>
      )}
      {p.canPublish ? (
        <button type="button" className="btn primary" onClick={openPublish} disabled={pending}>{ui.publish}</button>
      ) : null}
    </div>
  );

  return (
    <>
      {p.readOnly ? <div className="notice ed-note" role="status">{p.readOnlyText}</div> : null}
      {msg ? (
        <div className={`notice ed-note ${msg.good ? "good" : "bad"}`} role={msg.good ? "status" : "alert"}>
          {msg.text}
        </div>
      ) : null}
      <div className="ed-main">
        <div className="ed-puck">
          <Puck
            config={config}
            data={data as unknown as Data}
            onChange={onChange}
            metadata={{ editing: true }}
            overrides={{ header: () => bar }}
            permissions={p.readOnly ? { drag: false, duplicate: false, delete: false, edit: false, insert: false } : undefined}
            viewports={[
              { width: 1280, label: ui.desktop, icon: "Monitor" },
              { width: 768, label: ui.tablet, icon: "Tablet" },
              { width: 390, label: ui.phone, icon: "Smartphone" },
            ]}
            height="100%"
          />
        </div>
        {showVersions ? (
          <aside className="ed-versions" aria-label={ui.versionsTitle}>
            <div className="row">
              <h2 className="grow">{ui.versionsTitle}</h2>
              <button type="button" className="btn" onClick={() => setShowVersions(false)}>{ui.close}</button>
            </div>
            {p.versions.length === 0 ? <p className="muted">{ui.versionsNone}</p> : null}
            <ul className="ed-vlist">
              {p.versions.map((v) => (
                <li key={v.id}>
                  <span className={v.live ? "badge good" : "badge"}>{v.live ? ui.versionLive : ui.versionEarlier}</span>
                  <span className="grow">
                    {v.when} UTC · {v.by}
                  </span>
                  {p.readOnly ? null : (
                    <button type="button" className="btn" onClick={() => restore(v.id)} disabled={pending}>{ui.restore}</button>
                  )}
                </li>
              ))}
            </ul>
            <p className="muted ed-small">{ui.versionsKept}</p>
          </aside>
        ) : null}
      </div>
      <dialog ref={dialog} className="infodialog" aria-label={ui.publishTitle}>
        <div className="infodialog-head">
          <h3>{ui.publishTitle}</h3>
        </div>
        <div className="infodialog-body stack">
          {check && check.blockers.length > 0 ? (
            <div className="notice bad" role="alert">
              <b>{ui.blockersTitle}</b>
              <ul className="ed-list">{check.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
          ) : null}
          {check && check.wording.length > 0 ? (
            <>
              <div className="notice bad" role="alert">
                <b>{ui.wordingTitle}</b>
                <ul className="ed-list">{check.wording.map((w) => <li key={w}>{w}</li>)}</ul>
                <p>{ui.wordingHelp}</p>
              </div>
              <div className="pb-fieldrow">
                <span id="ed-accept">{ui.wordingAccept}</span>
                <button type="button" role="switch" className="toggle" aria-checked={accept} aria-labelledby="ed-accept" onClick={() => setAccept((v) => !v)} />
              </div>
            </>
          ) : null}
          {check && check.blockers.length === 0 && check.wording.length === 0 ? <div className="notice good" role="status">{ui.allClear}</div> : null}
          <p className="muted ed-small">{ui.disclaimerOk}</p>
          <div className="row">
            <button type="button" className="btn primary" onClick={publish} disabled={!canSend}>{ui.publish}</button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>{ui.backToEditor}</button>
          </div>
          <div className="field">
            <label htmlFor="ed-when">{ui.scheduleLabel}</label>
            <div className="row">
              <input id="ed-when" className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              <button type="button" className="btn" onClick={schedule} disabled={!canSend || when === ""}>{ui.scheduleButton}</button>
            </div>
            <p className="muted ed-small">{ui.scheduleHelp}</p>
          </div>
        </div>
      </dialog>
    </>
  );
}
