import { describe, expect, it } from "vitest";
import {
  LotteryDataError,
  fingerprint,
  normalize4d,
  normalizeAll,
  normalizeThai,
  normalizeToto,
  parseMoney,
  parseSingaporeDate,
  type TotoRaw,
} from "@/lib/lottery/normalize";

const GROUPS = Array.from({ length: 7 }, (_, i) => ({ group: `Group ${i + 1}`, amount: i === 0 ? "-" : "$10", shares: i === 0 ? "-" : "1,234" }));
const TOTO: TotoRaw = {
  drawNumber: 4241, date: "Mon, 07 Dec 2026", numbers: [47, 12, 14, 20, 21, 48], additional: 40,
  jackpot: "$1,270,024", groups: GROUPS,
};

describe("dates and money", () => {
  it("reads Singapore dates", () => {
    expect(parseSingaporeDate("Mon, 07 Dec 2026")).toBe("2026-12-07");
    expect(parseSingaporeDate("Sat, 9 Dec 2023")).toBe("2023-12-09");
  });
  it("rejects bad dates", () => {
    expect(() => parseSingaporeDate("Mon, 31 Feb 2026")).toThrow(LotteryDataError);
    expect(() => parseSingaporeDate("hello")).toThrow(LotteryDataError);
  });
  it("reads money and counts", () => {
    expect(parseMoney("$1,200,779")).toBe("1200779.00");
    expect(parseMoney("-")).toBeNull();
    expect(() => parseMoney("12 dollars")).toThrow(LotteryDataError);
  });
});

describe("TOTO", () => {
  it("sorts the six numbers and keeps the additional separately", () => {
    const d = normalizeToto(TOTO);
    expect(d.drawKey).toBe("4241");
    expect(d.drawDate).toBe("2026-12-07");
    expect(d.results.filter((r) => r.tier === "main").map((r) => r.value)).toEqual(["12", "14", "20", "21", "47", "48"]);
    expect(d.results.find((r) => r.tier === "additional")?.value).toBe("40");
    expect((d.details.groups as unknown[]).length).toBe(7);
    expect(d.details.jackpot).toBe("1270024.00");
  });
  it("rejects repeats, out of range, additional inside the six, wrong group count", () => {
    expect(() => normalizeToto({ ...TOTO, numbers: [1, 1, 2, 3, 4, 5] })).toThrow(/repeated/);
    expect(() => normalizeToto({ ...TOTO, numbers: [1, 2, 3, 4, 5, 50] })).toThrow(/1 to 49/);
    expect(() => normalizeToto({ ...TOTO, additional: 12 })).toThrow(/additional/);
    expect(() => normalizeToto({ ...TOTO, groups: GROUPS.slice(0, 6) })).toThrow(/7 prize groups/);
  });
});

const TEN = Array.from({ length: 10 }, (_, i) => String(i * 1111).padStart(4, "0"));
describe("4D", () => {
  const raw = { drawNumber: 5571, date: "Sun, 06 Dec 2026", first: "0437", second: "2021", third: "5219", starter: TEN, consolation: TEN };
  it("stores 23 results", () => {
    const d = normalize4d(raw);
    expect(d.results).toHaveLength(23);
    expect(d.results[0]).toMatchObject({ tier: "first", value: "0437" });
  });
  it("keeps leading zeros and rejects bad numbers", () => {
    expect(normalize4d(raw).results[0]!.value).toBe("0437");
    expect(() => normalize4d({ ...raw, first: "437" })).toThrow(/first/);
    expect(() => normalize4d({ ...raw, starter: TEN.slice(0, 9) })).toThrow(/starter/);
  });
  it("accepts the shorter starter lists of the early years but not 10 consolation short", () => {
    const early = normalize4d({ ...raw, starter: TEN.slice(0, 6) });
    expect(early.results).toHaveLength(19);
    expect(() => normalize4d({ ...raw, consolation: TEN.slice(0, 8) })).toThrow(/consolation/);
  });
});

function thai(): Parameters<typeof normalizeThai>[0] {
  const block = (n: number, digits: number, price: string) => ({
    price, number: Array.from({ length: n }, (_, i) => ({ round: i + 1, value: String(i + 1).padStart(digits, "0") })),
  });
  return {
    date: "2026-12-01", period: [45, 46],
    data: {
      first: block(1, 6, "6000000.00"), second: block(5, 6, "200000.00"), third: block(10, 6, "80000.00"),
      fourth: block(50, 6, "40000.00"), fifth: block(100, 6, "20000.00"), last2: block(1, 2, "2000.00"),
      last3f: block(2, 3, "4000.00"), last3b: block(2, 3, "4000.00"), near1: block(2, 6, "100000.00"),
    },
  };
}
describe("Thailand", () => {
  it("accepts a full draw: 173 numbers", () => {
    const d = normalizeThai(thai());
    expect(d.drawKey).toBe("2026-12-01");
    expect(d.results).toHaveLength(173);
    expect(d.details.period).toEqual([45, 46]);
  });
  it("rejects a short tier and a bad number", () => {
    const short = thai();
    short.data.fifth!.number!.pop();
    expect(() => normalizeThai(short)).toThrow(/fifth/);
    const bad = thai();
    bad.data.last2!.number![0]!.value = "123";
    expect(() => normalizeThai(bad)).toThrow(/last2/);
  });
  it("accepts the older structure before September 2015 and rejects it after", () => {
    const old = thai();
    old.date = "2012-05-02";
    delete old.data.last3f;
    old.data.last3b = { price: "4000.00", number: [1, 2, 3, 4].map((n) => ({ round: n, value: String(n).padStart(3, "0") })) };
    const d = normalizeThai(old);
    expect(d.results).toHaveLength(173);
    expect(d.details.era).toBe("before-2015-09");
    expect(() => normalizeThai({ ...old, date: "2015-09-01" })).toThrow(/last3f/);
    expect(() => normalizeThai({ ...thai(), date: "2012-05-02" })).toThrow(/last3f/);
  });
});

describe("helpers", () => {
  it("fingerprint ignores order", () => {
    const a = normalizeToto(TOTO).results;
    expect(fingerprint(a)).toBe(fingerprint([...a].reverse()));
    const b = normalizeToto({ ...TOTO, additional: 41 }).results;
    expect(fingerprint(a)).not.toBe(fingerprint(b));
  });
  it("normalizeAll collects errors and catches duplicates", () => {
    const r = normalizeAll([TOTO, TOTO, { ...TOTO, drawNumber: 4242, numbers: [1, 1, 2, 3, 4, 5] }], normalizeToto);
    expect(r.draws).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
});
