import { TickerNoteFields } from "@/components/TickerNoteFields";
import { tr } from "@/lib/adminT";
import { requirePermission } from "@/lib/auth/current";
import { getT } from "@/lib/t";
import { noteStatus } from "@/lib/tickerNotes";
import { listNotes } from "@/lib/tickerNotesDb";
import { addNote, copyBuiltIn, removeNote, saveNote, shiftNote } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

export default async function TickerAdminPage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { saved, error } = await searchParams;
  const t = await getT();
  const notes = await listNotes();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="stack">
      <h2>{tr(t, "admin.ticker.title", "Ticker")}</h2>
      <p className="muted">
        {tr(t, "admin.ticker.intro", "Tips and updates that scroll after the numbers in the ticker. Turn the whole strip on or off under Settings > General > Site. Dates use UTC. A note with a page condition hides itself while that page is off. While this list is empty the site shows its built-in tips. Once you add a note, only your notes show.")}
      </p>
      {saved ? <div className="notice good" role="status">{saved}</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}

      {notes.length === 0 ? (
        <section className="panel stack">
          <h3>{tr(t, "admin.ticker.builtInTitle", "Built-in tips are showing")}</h3>
          <p className="muted">{tr(t, "admin.ticker.builtInHelp", "Copy them here to edit, reorder or switch them off one by one.")}</p>
          <form action={copyBuiltIn}><button type="submit" className="btn primary">{tr(t, "admin.ticker.copyBuiltIn", "Copy the built-in tips here")}</button></form>
        </section>
      ) : null}

      <section className="panel">
        <h3>{tr(t, "admin.ticker.addTitle", "Add a note")}</h3>
        <form action={addNote} className="stack" style={{ maxWidth: 560 }}>
          <TickerNoteFields prefix="new" />
          <div><button type="submit" className="btn primary">{tr(t, "admin.ticker.addButton", "Add note")}</button></div>
        </form>
      </section>

      {notes.map((n, i) => {
        const status = noteStatus(n, today);
        const badge = { live: ["good", tr(t, "admin.ticker.showing", "Showing")], scheduled: ["warn", tr(t, "admin.ticker.starts", `Starts ${n.startsOn}`, { date: n.startsOn ?? "" })], expired: ["bad", tr(t, "admin.ticker.ended", `Ended ${n.endsOn}`, { date: n.endsOn ?? "" })], off: ["warn", tr(t, "admin.ticker.switchedOff", "Switched off")] }[status];
        return (
          <section key={n.id} className="panel stack">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{n.kind === "update" ? tr(t, "admin.ticker.update", "Update") : tr(t, "admin.ticker.tip", "Tip")} {i + 1}</strong>
              <span className={`badge ${badge[0]}`}>{badge[1]}</span>
            </div>
            <form action={saveNote} className="stack" style={{ maxWidth: 560 }}>
              <input type="hidden" name="id" value={n.id} />
              <TickerNoteFields prefix={`n${n.id}`} note={n} />
              <div><button type="submit" className="btn primary">{tr(t, "admin.ticker.save", "Save")}</button></div>
            </form>
            <div className="row">
              <form action={shiftNote}>
                <input type="hidden" name="id" value={n.id} />
                <input type="hidden" name="direction" value="up" />
                <button type="submit" className="btn" disabled={i === 0}>{tr(t, "admin.ticker.moveUp", "Move up")}</button>
              </form>
              <form action={shiftNote}>
                <input type="hidden" name="id" value={n.id} />
                <input type="hidden" name="direction" value="down" />
                <button type="submit" className="btn" disabled={i === notes.length - 1}>{tr(t, "admin.ticker.moveDown", "Move down")}</button>
              </form>
              <form action={removeNote}>
                <input type="hidden" name="id" value={n.id} />
                <button type="submit" className="btn danger">{tr(t, "admin.ticker.delete", "Delete")}</button>
              </form>
            </div>
          </section>
        );
      })}
    </div>
  );
}
