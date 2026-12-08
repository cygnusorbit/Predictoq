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
