import { activeNotes, noteText, type NoteRow } from "@/lib/tickerNotes";
import { tickerTips, type TickerTip } from "@/lib/tickerTips";

export type TickerItem = { id: string; kind: "tip" | "update"; text: string };

type Input = {
  rows: NoteRow[];
  locale: string;
  today: string;
  lottery: boolean;
  malaysia: boolean;
  /** Translates a built-in tip key. */
  builtIn: (tip: TickerTip) => string;
};

/** Admin notes when there are any (even all switched off), otherwise the built-in tips. */
export function tickerItems({ rows, locale, today, lottery, malaysia, builtIn }: Input): TickerItem[] {
  if (rows.length === 0) return tickerTips({ lottery, malaysia }).map((tip) => ({ id: `built-in-${tip.key}`, kind: tip.kind, text: builtIn(tip) }));
  return activeNotes(rows, { today, lottery, malaysia }).map((r) => ({ id: `note-${r.id}`, kind: r.kind === "update" ? "update" : "tip", text: noteText(r, locale) }));
}
