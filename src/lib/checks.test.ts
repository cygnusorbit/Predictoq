import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/lib/db/client";
import { dataFlags } from "@/lib/db/schema";
import { prepareTestDb, resetTestDb } from "@/test/db";
import { registerSource, upsertObservation } from "@/lib/store";
import { isExpectedDay } from "@/lib/tradingCalendar";
import { findBadLinks, findGaps, findJumps, recordFlags } from "@/lib/checks";

beforeAll(prepareTestDb);
afterAll(closeDb);
beforeEach(async () => {
  await resetTestDb();
  await registerSource({
    code: "eia",
    name: "EIA",
    pageUrl: "https://www.eia.gov/opendata/",
    license: "",
    schedule: "",
    timezone: "America/New_York",
  });
});

const put = (obsDate: string, value: number) =>
  upsertObservation({ seriesCode: "X", obsDate, value, sourceCode: "eia", collectedAt: `${obsDate}T23:00:00Z` });

describe("isExpectedDay", () => {
  it("a weekend is not expected", () => {
    expect(isExpectedDay("X", "2026-12-05")).toBe(false); // Saturday
    expect(isExpectedDay("X", "2026-12-06")).toBe(false); // Sunday
  });
  it("a weekday is expected", () => {
    expect(isExpectedDay("X", "2026-12-07")).toBe(true); // Monday
  });
  it("a listed holiday is not expected", () => {
    expect(isExpectedDay("X", "2026-12-25", ["2026-12-25"])).toBe(false);
  });
});

describe("findGaps", () => {
  it("a weekend is not a gap", async () => {
    await put("2026-12-04", 1); // Fri
    await put("2026-12-07", 1); // Mon
    expect(await findGaps("X", "2026-12-04", "2026-12-07")).toEqual([]);
  });

  it("a missing weekday is a gap", async () => {
    await put("2026-12-07", 1); // Mon
    await put("2026-12-09", 1); // Wed
    expect(await findGaps("X", "2026-12-07", "2026-12-09")).toEqual(["2026-12-08"]);
  });

  it("a listed holiday is not a gap", async () => {
    await put("2026-12-24", 1);
    await put("2026-12-28", 1);
    expect(await findGaps("X", "2026-12-24", "2026-12-28", ["2026-12-25"])).toEqual([]);
  });
});

describe("findJumps", () => {
  it("a jump over 20 percent is flagged", async () => {
    await put("2026-12-01", 100);
    await put("2026-12-02", 110);
    await put("2026-12-03", 150);
    expect(await findJumps("X", 20)).toEqual(["2026-12-03"]);
  });

  it("a drop over the limit is flagged too", async () => {
    await put("2026-12-01", 100);
    await put("2026-12-02", 70);
    expect(await findJumps("X", 20)).toEqual(["2026-12-02"]);
  });

  it("a zero previous value does not crash", async () => {
    await put("2026-12-01", 0);
    await put("2026-12-02", 5);
    await expect(findJumps("X", 20)).resolves.toEqual([]);
  });
});

describe("findBadLinks", () => {
  it("a source with a bad link is flagged", async () => {
    await getDb().execute(
      sql`INSERT INTO sources (code, name, page_url) VALUES ('old', 'Old', 'http://example.org/page?token=abc')`,
    );
    expect(await findBadLinks()).toEqual(["old"]);
  });

  it("good links are not flagged", async () => {
    expect(await findBadLinks()).toEqual([]);
  });
});

describe("recordFlags", () => {
  it("writes gap, jump and badlink flags and returns how many were added", async () => {
    await put("2026-12-07", 100);
    await put("2026-12-09", 200); // gap on 12-08 and a jump
    await getDb().execute(sql`INSERT INTO sources (code, name, page_url) VALUES ('old', 'Old', 'http://x.org')`);
    const added = await recordFlags("X");
    expect(added).toBe(3);
    const kinds = (await getDb().select().from(dataFlags)).map((f) => f.kind).sort();
    expect(kinds).toEqual(["badlink", "gap", "jump"]);
  });

  it("is idempotent", async () => {
    await put("2026-12-07", 100);
    await put("2026-12-09", 200);
    await recordFlags("X");
    expect(await recordFlags("X")).toBe(0);
  });
});

const weekdays = (from: string, to: string, skip: string[] = []) => {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (isExpectedDay("X", d, []) && !skip.includes(d)) out.push(d);
  }
  return out;
};

describe("recordFlags only looks at recent days", () => {
  it("ignores old gaps and old jumps (imported history) but flags new ones", async () => {
    // Old history: a missing weekday (2020-01-02) and a huge jump (2020-04-20).
    for (const d of ["2020-01-01", "2020-01-03", "2020-04-17"]) await put(d, 50);
    await put("2020-04-20", 5);
    // Recent: every weekday present at 60, except Tue 2026-12-01 missing and a big jump on Wed 12-02.
    for (const d of weekdays("2026-11-10", "2026-12-01", ["2026-12-01"])) await put(d, 60);
    await put("2026-12-02", 100);
    const added = await recordFlags("X");
    const flags = await getDb().select().from(dataFlags);
    expect(flags.map((f) => `${f.kind}:${f.obsDate}`).sort()).toEqual(["gap:2026-12-01", "jump:2026-12-02"]);
    expect(added).toBe(2);
  });

  it("a wider window finds older problems", async () => {
    for (const d of weekdays("2026-10-05", "2026-12-02", ["2026-11-04"])) await put(d, 60);
    expect(await recordFlags("X", { recentDays: 7 })).toBe(0);
    expect(await recordFlags("X", { recentDays: 60 })).toBe(1);
  });
});
