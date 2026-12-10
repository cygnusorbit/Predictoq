import { describe, expect, it } from "vitest";
import { tickerItems } from "@/lib/tickerFeed";
import type { NoteRow } from "@/lib/tickerNotes";

const base = { locale: "en", today: "2026-12-10", lottery: true, malaysia: true, builtIn: (t: { key: string }) => `built-in ${t.key}` };
const row = (over: Partial<NoteRow>): NoteRow => ({ id: 1, kind: "tip", textEn: "mine", textTh: "ของฉัน", enabled: 1, requires: "", startsOn: null, endsOn: null, sortOrder: 0, ...over });

describe("tickerItems", () => {
  it("falls back to the built-in tips when the admin has no notes", () => {
    const items = tickerItems({ ...base, rows: [] });
    expect(items.map((i) => i.text)).toContain("built-in markets");
    expect(items.every((i) => i.id.startsWith("built-in-"))).toBe(true);
  });
  it("uses the admin notes instead, in the visitor's language", () => {
    expect(tickerItems({ ...base, rows: [row({})] })).toEqual([{ id: "note-1", kind: "tip", text: "mine" }]);
    expect(tickerItems({ ...base, locale: "th", rows: [row({})] })[0]?.text).toBe("ของฉัน");
  });
  it("shows nothing when every admin note is switched off, not the built-in tips", () => {
    expect(tickerItems({ ...base, rows: [row({ enabled: 0 })] })).toEqual([]);
  });
});
