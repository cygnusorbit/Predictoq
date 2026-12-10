import { describe, expect, it } from "vitest";
import { activeNotes, noteStatus, noteText, validateNote, type NoteRow } from "@/lib/tickerNotes";

const form = { kind: "tip", textEn: "Hello", textTh: "", enabled: "1", requires: "", startsOn: "", endsOn: "" };
const row = (over: Partial<NoteRow>): NoteRow => ({ id: 1, kind: "tip", textEn: "a", textTh: "", enabled: 1, requires: "", startsOn: null, endsOn: null, sortOrder: 0, ...over });
const ctx = { today: "2026-12-10", lottery: true, malaysia: true };

describe("validateNote", () => {
  it("accepts a plain note and trims it", () => {
    expect(validateNote({ ...form, textEn: "  Hello  " })).toEqual({
      ok: true,
      value: { kind: "tip", textEn: "Hello", textTh: "", enabled: true, requires: "", startsOn: null, endsOn: null },
    });
  });
  it("refuses an empty English text, a long text, a bad kind and a bad requirement", () => {
    expect(validateNote({ ...form, textEn: "   " }).ok).toBe(false);
    expect(validateNote({ ...form, textEn: "x".repeat(141) }).ok).toBe(false);
    expect(validateNote({ ...form, textTh: "x".repeat(141) }).ok).toBe(false);
    expect(validateNote({ ...form, kind: "ad" }).ok).toBe(false);
    expect(validateNote({ ...form, requires: "admin" }).ok).toBe(false);
  });
  it("checks dates are real and in order", () => {
    expect(validateNote({ ...form, startsOn: "2026-02-30" }).ok).toBe(false);
    expect(validateNote({ ...form, endsOn: "tomorrow" }).ok).toBe(false);
    expect(validateNote({ ...form, startsOn: "2026-12-10", endsOn: "2026-12-09" }).ok).toBe(false);
    expect(validateNote({ ...form, startsOn: "2026-12-10", endsOn: "2026-12-10" }).ok).toBe(true);
  });
  it("reads the switch as on only for 1", () => {
    const off = validateNote({ ...form, enabled: "0" });
    expect(off.ok && off.value.enabled).toBe(false);
  });
});

describe("activeNotes", () => {
  it("drops switched-off, not-yet-started and expired notes", () => {
    const rows = [row({ id: 1, enabled: 0 }), row({ id: 2, startsOn: "2026-12-11" }), row({ id: 3, endsOn: "2026-12-09" }), row({ id: 4 })];
    expect(activeNotes(rows, ctx).map((r) => r.id)).toEqual([4]);
  });
  it("includes the start and end day themselves", () => {
    expect(activeNotes([row({ startsOn: "2026-12-10", endsOn: "2026-12-10" })], ctx)).toHaveLength(1);
  });
  it("hides lottery notes while the lottery is off and Malaysia notes while no Malaysian game is on", () => {
    const rows = [row({ id: 1, requires: "lottery" }), row({ id: 2, requires: "malaysia" })];
    expect(activeNotes(rows, { ...ctx, lottery: false }).map((r) => r.id)).toEqual([]);
    expect(activeNotes(rows, { ...ctx, malaysia: false }).map((r) => r.id)).toEqual([1]);
    expect(activeNotes(rows, ctx).map((r) => r.id)).toEqual([1, 2]);
  });
  it("sorts by order, then id", () => {
    const rows = [row({ id: 3, sortOrder: 2 }), row({ id: 2, sortOrder: 1 }), row({ id: 1, sortOrder: 1 })];
    expect(activeNotes(rows, ctx).map((r) => r.id)).toEqual([1, 2, 3]);
  });
});

describe("noteText and noteStatus", () => {
  it("uses Thai only when asked for and written", () => {
    expect(noteText({ textEn: "Hi", textTh: "สวัสดี" }, "th")).toBe("สวัสดี");
    expect(noteText({ textEn: "Hi", textTh: "" }, "th")).toBe("Hi");
    expect(noteText({ textEn: "Hi", textTh: "สวัสดี" }, "en")).toBe("Hi");
  });
  it("names why a note is not live", () => {
    expect(noteStatus({ enabled: 0, startsOn: null, endsOn: null }, "2026-12-10")).toBe("off");
    expect(noteStatus({ enabled: 1, startsOn: "2026-12-11", endsOn: null }, "2026-12-10")).toBe("scheduled");
    expect(noteStatus({ enabled: 1, startsOn: null, endsOn: "2026-12-09" }, "2026-12-10")).toBe("expired");
    expect(noteStatus({ enabled: 1, startsOn: null, endsOn: null }, "2026-12-10")).toBe("live");
  });
});
