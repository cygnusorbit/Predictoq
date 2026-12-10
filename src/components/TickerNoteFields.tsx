import { Toggle } from "@/components/Toggle";
import { tr } from "@/lib/adminT";
import { getT } from "@/lib/t";
import { NOTE_MAX, type NoteRow } from "@/lib/tickerNotes";

type Props = { prefix: string; note?: NoteRow };

/** The fields of one ticker note, shared by the add form and each edit form. */
export async function TickerNoteFields({ prefix, note }: Props) {
  const t = await getT();
  return (
    <>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field">
          <label htmlFor={`${prefix}-kind`}>{tr(t, "admin.ticker.fields.type", "Type")}</label>
          <select id={`${prefix}-kind`} name="kind" className="input" defaultValue={note?.kind ?? "tip"}>
            <option value="tip">{tr(t, "admin.ticker.tip", "Tip")}</option>
            <option value="update">{tr(t, "admin.ticker.update", "Update")}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-requires`}>{tr(t, "admin.ticker.fields.showWhen", "Show when")}</label>
          <select id={`${prefix}-requires`} name="requires" className="input" defaultValue={note?.requires ?? ""}>
            <option value="">{tr(t, "admin.ticker.fields.always", "Always")}</option>
            <option value="lottery">{tr(t, "admin.ticker.fields.lotteryOn", "The Lottery pages are on")}</option>
            <option value="malaysia">{tr(t, "admin.ticker.fields.malaysiaOn", "A Malaysian lottery game is on")}</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-en`}>{tr(t, "admin.ticker.fields.textEn", `English text (up to ${NOTE_MAX} characters)`, { max: NOTE_MAX })}</label>
        <input id={`${prefix}-en`} name="textEn" className="input" maxLength={NOTE_MAX} required defaultValue={note?.textEn ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}-th`}>{tr(t, "admin.ticker.fields.textTh", "Thai text (optional, English shows when empty)")}</label>
        <input id={`${prefix}-th`} name="textTh" className="input" maxLength={NOTE_MAX} defaultValue={note?.textTh ?? ""} />
      </div>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field">
          <label htmlFor={`${prefix}-from`}>{tr(t, "admin.ticker.fields.from", "Show from (optional)")}</label>
          <input id={`${prefix}-from`} name="startsOn" type="date" className="input" defaultValue={note?.startsOn ?? ""} />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-to`}>{tr(t, "admin.ticker.fields.until", "Show until (optional)")}</label>
          <input id={`${prefix}-to`} name="endsOn" type="date" className="input" defaultValue={note?.endsOn ?? ""} />
        </div>
        <div className="row" style={{ gap: "var(--sp-2)" }}>
          <span>{tr(t, "admin.ticker.fields.shown", "Shown")}</span>
          <Toggle name="enabled" label={tr(t, "admin.ticker.fields.toggle", "Show this note")} defaultChecked={note ? note.enabled === 1 : true} />
        </div>
      </div>
    </>
  );
}
