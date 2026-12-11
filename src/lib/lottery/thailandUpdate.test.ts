import { describe, expect, it } from "vitest";
import type { DrawInput } from "@/lib/lottery/normalize";
import { formatThailandNote, runThailandUpdate } from "@/lib/lottery/thailandUpdate";

const NOW = new Date("2026-12-17T03:00:00Z");

/** A complete, valid GLO draw (same tier counts and digit lengths the real service returns). */
function glo(date: string) {
  const tier = (price: string, count: number, digits: number) => ({
    price,
    number: Array.from({ length: count }, (_, i) => ({ round: i + 1, value: String(i + 1).padStart(digits, "0") })),
  });
  return {
    date,
    period: [47, 48],
    data: {
      first: tier("6000000.00", 1, 6), second: tier("200000.00", 5, 6), third: tier("80000.00", 10, 6),
      fourth: tier("40000.00", 50, 6), fifth: tier("20000.00", 100, 6), last2: tier("2000.00", 1, 2),
      last3f: tier("4000.00", 2, 3), last3b: tier("4000.00", 2, 3), near1: tier("100000.00", 2, 6),
    },
  };
}

/** A fake GLO: periods list per year, results per date. */
function fakeGlo(periods: Record<number, string[]>, results: Record<string, unknown>, calls: string[] = []): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}"));
    calls.push(`${String(url).split("/api/")[1]} ${JSON.stringify(body)}`);
    if (String(url).endsWith("lottery/getPeriodsByYear")) {
      return new Response(JSON.stringify({ response: { result: (periods[body.year] ?? []).map((date) => ({ date })) } }));
    }
    const date = `${body.year}-${body.month}-${body.date}`;
    return new Response(JSON.stringify({ response: { result: results[date] ?? null } }));
  }) as unknown as typeof fetch;
}

describe("Thailand daily update", () => {
  it("stores a new draw from the official date list and reports one line", async () => {
    const stored: DrawInput[] = [];
    const note = await runThailandUpdate(NOW, {
      fetchImpl: fakeGlo({ 2026: ["2026-12-01", "2026-12-16"] }, { "2026-12-16": glo("2026-12-16") }),
      latestStored: async () => "2026-12-01",
      add: async (inputs) => { stored.push(...inputs); return { added: inputs.length, skipped: 0, conflicts: [] }; },
      delayMs: 0,
    });
    expect(stored.map((d) => d.drawDate)).toEqual(["2026-12-16"]);
    expect(note).toBe("Thailand GLO: latest 2026-12-16 (ok), 1 new draw record(s) stored.");
  });

  it("asks nothing while the newest stored draw is too recent for a newer one to exist", async () => {
    const calls: string[] = [];
    const note = await runThailandUpdate(NOW, {
      fetchImpl: fakeGlo({}, {}, calls),
      latestStored: async () => "2026-12-16",
      add: async () => { throw new Error("must not be called"); },
      delayMs: 0,
    });
    expect(calls).toEqual([]);
    expect(note).toBe("Thailand GLO: latest 2026-12-16 (ok), 0 new draw record(s) stored.");
  });

  it("follows a moved draw date (the official list decides, not the 1st and 16th)", async () => {
    const stored: DrawInput[] = [];
    await runThailandUpdate(new Date("2027-01-04T03:00:00Z"), {
      fetchImpl: fakeGlo({ 2026: ["2026-12-16", "2027-01-02"], 2027: ["2027-01-02"] }, { "2027-01-02": glo("2027-01-02") }),
      latestStored: async () => "2026-12-16",
      add: async (inputs) => { stored.push(...inputs); return { added: inputs.length, skipped: 0, conflicts: [] }; },
      delayMs: 0,
    });
    expect(stored.map((d) => d.drawDate)).toEqual(["2027-01-02"]);
  });

  it("does not ask for a date that is not drawn yet or has no result", async () => {
    const note = await runThailandUpdate(NOW, {
      fetchImpl: fakeGlo({ 2026: ["2026-12-16", "2026-12-31"] }, {}),
      latestStored: async () => "2026-12-01",
      add: async () => { throw new Error("must not be called"); },
      delayMs: 0,
    });
    expect(note).toContain("latest 2026-12-01");
    expect(note).toContain("0 new draw record(s)");
  });

  it("counts a draw that fails the checks and stores the good one", async () => {
    const bad = glo("2026-12-16");
    bad.data.first.number = [];
    let count = 0;
    const note = await runThailandUpdate(new Date("2027-01-04T03:00:00Z"), {
      fetchImpl: fakeGlo({ 2026: ["2026-12-16", "2027-01-02"], 2027: ["2027-01-02"] }, { "2026-12-16": bad, "2027-01-02": glo("2027-01-02") }),
      latestStored: async () => "2026-12-01",
      add: async (inputs) => { count = inputs.length; return { added: inputs.length, skipped: 0, conflicts: [] }; },
      delayMs: 0,
    });
    expect(count).toBe(1);
    expect(note).toContain("1 draw(s) rejected");
  });

  it("catches up across several years, not only the first and the last", async () => {
    const stored: DrawInput[] = [];
    await runThailandUpdate(new Date("2026-12-17T03:00:00Z"), {
      fetchImpl: fakeGlo({ 2024: ["2024-12-16"], 2025: ["2025-06-16"], 2026: [] }, { "2025-06-16": glo("2025-06-16") }),
      latestStored: async () => "2024-12-01",
      add: async (inputs) => { stored.push(...inputs); return { added: inputs.length, skipped: 0, conflicts: [] }; },
      delayMs: 0,
    });
    expect(stored.map((d) => d.drawDate)).toEqual(["2025-06-16"]);
  });

  it("reads both list types GLO offers", async () => {
    const calls: string[] = [];
    await runThailandUpdate(NOW, {
      fetchImpl: fakeGlo({ 2026: [] }, {}, calls),
      latestStored: async () => "2026-12-01",
      add: async () => { throw new Error("must not be called"); },
      delayMs: 0,
    });
    expect(calls.filter((c) => c.includes("CHECKED"))).toHaveLength(1);
    expect(calls.filter((c) => c.includes("BLOCKED"))).toHaveLength(1);
  });

  it("flags an overdue feed and the other problems", () => {
    expect(formatThailandNote("2026-11-20", NOW, 0, 0, 0)).toContain("OVERDUE, 27 days old");
    expect(formatThailandNote("2026-12-16", NOW, 0, 2, 1)).toContain("2 draw(s) rejected");
    expect(formatThailandNote("2026-12-16", NOW, 0, 2, 1)).toContain("1 stored draw(s) disagree");
    expect(formatThailandNote(null, NOW, 0, 0, 0)).toContain("no draws stored");
  });

  it("never throws: a failed request, a refusal and a strange answer all become a note", async () => {
    const deps = { latestStored: async () => "2026-12-01", add: async () => { throw new Error("must not be called"); }, delayMs: 0 };
    const boom = (async () => { throw new Error("network down"); }) as unknown as typeof fetch;
    const refuse = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    const strange = (async () => new Response(JSON.stringify({ response: { result: "oops" } }))) as unknown as typeof fetch;
    expect(await runThailandUpdate(NOW, { ...deps, fetchImpl: boom })).toBe("Thailand GLO: update failed (network down).");
    expect(await runThailandUpdate(NOW, { ...deps, fetchImpl: refuse })).toBe("Thailand GLO: update failed (HTTP 403).");
    expect(await runThailandUpdate(NOW, { ...deps, fetchImpl: strange })).toContain("update failed");
  });
});
