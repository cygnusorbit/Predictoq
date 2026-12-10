import { describe, expect, it } from "vitest";
import type { DrawInput } from "@/lib/lottery/normalize";
import { formatMagnumNote, recentDrawsUrl, runMagnumUpdate } from "@/lib/lottery/magnumUpdate";

const NIGHT = {
  DrawDate: "09/12/2026", DrawID: "460/26", DrawDay: "WED",
  FirstPrize: "3400", SecondPrize: "6190", ThirdPrize: "4815",
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`Special${i + 1}`, "8892"])),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`Console${i + 1}`, "3406"])),
  Official: true,
};
const NOW = new Date("2026-12-10T03:00:00Z");

const reply = (body: unknown, status = 200): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("Magnum daily update", () => {
  it("asks for the last 30 days", () => {
    expect(recentDrawsUrl(NOW)).toBe("https://www.magnum4d.my/results/past/between-dates/2026-11-10/2026-12-10/60");
  });

  it("stores what it reads and reports one line", async () => {
    const stored: DrawInput[] = [];
    const note = await runMagnumUpdate(NOW, {
      fetchImpl: reply([NIGHT]),
      add: async (inputs) => { stored.push(...inputs); return { added: inputs.length, skipped: 0, conflicts: [] }; },
    });
    expect(stored.map((d) => d.gameCode)).toEqual(["my_magnum_4d"]);
    expect(note).toBe("Magnum 4D: latest 2026-12-09 (ok), 1 new draw record(s) stored.");
  });

  it("flags an overdue feed, rejected draws and conflicts", () => {
    expect(formatMagnumNote("2026-12-01", NOW, 0, 0, 0)).toContain("OVERDUE, 9 days old");
    expect(formatMagnumNote("2026-12-09", NOW, 0, 2, 1)).toContain("2 draw(s) rejected");
    expect(formatMagnumNote("2026-12-09", NOW, 0, 2, 1)).toContain("1 stored draw(s) disagree");
    expect(formatMagnumNote(null, NOW, 0, 0, 0)).toContain("no draws returned");
  });

  it("stores the good draws and counts the bad one", async () => {
    let count = 0;
    const note = await runMagnumUpdate(NOW, {
      fetchImpl: reply([NIGHT, { ...NIGHT, DrawID: "459/26", DrawDate: "06/12/2026", DrawDay: "SUN", FirstPrize: "12" }]),
      add: async (inputs) => { count = inputs.length; return { added: inputs.length, skipped: 0, conflicts: [] }; },
    });
    expect(count).toBe(1);
    expect(note).toContain("1 draw(s) rejected");
  });

  it("never throws: a failed request, a refusal and a strange answer all become a note", async () => {
    const add = async () => { throw new Error("must not be called"); };
    const boom = (async () => { throw new Error("network down"); }) as unknown as typeof fetch;
    expect(await runMagnumUpdate(NOW, { fetchImpl: boom, add })).toBe("Magnum 4D: update failed (network down).");
    expect(await runMagnumUpdate(NOW, { fetchImpl: reply({}, 403), add })).toBe("Magnum 4D: update failed (HTTP 403).");
    expect(await runMagnumUpdate(NOW, { fetchImpl: reply({ oops: 1 }), add })).toContain("not a list");
    expect(await runMagnumUpdate(NOW, { fetchImpl: reply([]), add })).toContain("no draws returned");
  });

  it("reports a database problem instead of throwing", async () => {
    const note = await runMagnumUpdate(NOW, { fetchImpl: reply([NIGHT]), add: async () => { throw new Error("database offline"); } });
    expect(note).toBe("Magnum 4D: update failed (database offline).");
  });
});
