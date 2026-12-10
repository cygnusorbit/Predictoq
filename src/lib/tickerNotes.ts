export const NOTE_KINDS = ["tip", "update"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

/** What a note needs before it shows: nothing, the lottery pages on, or the lottery on with a Malaysian game on. */
export const NOTE_REQUIRES = ["", "lottery", "malaysia"] as const;
export type NoteRequires = (typeof NOTE_REQUIRES)[number];

export const NOTE_MAX = 140;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type NoteRow = {
  id: number;
  kind: string;
  textEn: string;
  textTh: string;
  enabled: number;
  requires: string;
  startsOn: string | null;
  endsOn: string | null;
  sortOrder: number;
};

export type NoteInput = {
  kind: NoteKind;
  textEn: string;
  textTh: string;
  enabled: boolean;
  requires: NoteRequires;
  startsOn: string | null;
  endsOn: string | null;
};

export type NoteResult = { ok: true; value: NoteInput } | { ok: false; error: string };

const isKind = (v: string): v is NoteKind => (NOTE_KINDS as readonly string[]).includes(v);
const isRequires = (v: string): v is NoteRequires => (NOTE_REQUIRES as readonly string[]).includes(v);

function realDate(v: string): boolean {
  if (!DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Checks one note from the admin form. Text is plain: it is escaped when shown. */
export function validateNote(raw: { kind: string; textEn: string; textTh: string; enabled: string; requires: string; startsOn: string; endsOn: string }): NoteResult {
  const textEn = raw.textEn.trim();
  const textTh = raw.textTh.trim();
  if (!isKind(raw.kind)) return { ok: false, error: "Choose Tip or Update." };
  if (textEn === "") return { ok: false, error: "The English text is required." };
  if (textEn.length > NOTE_MAX) return { ok: false, error: `The English text is longer than ${NOTE_MAX} characters.` };
  if (textTh.length > NOTE_MAX) return { ok: false, error: `The Thai text is longer than ${NOTE_MAX} characters.` };
  if (!isRequires(raw.requires)) return { ok: false, error: "Unknown page requirement." };
  const startsOn = raw.startsOn.trim();
  const endsOn = raw.endsOn.trim();
  if (startsOn !== "" && !realDate(startsOn)) return { ok: false, error: "The start date is not a real date." };
  if (endsOn !== "" && !realDate(endsOn)) return { ok: false, error: "The end date is not a real date." };
  if (startsOn !== "" && endsOn !== "" && endsOn < startsOn) return { ok: false, error: "The end date is before the start date." };
  return {
    ok: true,
    value: { kind: raw.kind, textEn, textTh, enabled: raw.enabled === "1", requires: raw.requires, startsOn: startsOn === "" ? null : startsOn, endsOn: endsOn === "" ? null : endsOn },
  };
}

export type NoteContext = { today: string; lottery: boolean; malaysia: boolean };

/** Notes that show today: switched on, inside their dates, and with their page requirement met. In admin order. */
export function activeNotes(rows: NoteRow[], ctx: NoteContext): NoteRow[] {
  return rows
    .filter((r) => {
      if (r.enabled !== 1) return false;
      if (r.startsOn !== null && ctx.today < r.startsOn) return false;
      if (r.endsOn !== null && ctx.today > r.endsOn) return false;
      if (r.requires === "lottery" && !ctx.lottery) return false;
      if (r.requires === "malaysia" && !(ctx.lottery && ctx.malaysia)) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

/** Thai text when the visitor reads Thai and one was written, otherwise English. */
export function noteText(row: Pick<NoteRow, "textEn" | "textTh">, locale: string): string {
  return locale === "th" && row.textTh.trim() !== "" ? row.textTh : row.textEn;
}

/** Why a note is not showing right now, for the admin list. "" when it is showing or only waits on a page being on. */
export function noteStatus(row: Pick<NoteRow, "enabled" | "startsOn" | "endsOn">, today: string): "off" | "scheduled" | "expired" | "live" {
  if (row.enabled !== 1) return "off";
  if (row.startsOn !== null && today < row.startsOn) return "scheduled";
  if (row.endsOn !== null && today > row.endsOn) return "expired";
  return "live";
}
