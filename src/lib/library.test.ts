import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db/client";
import { dataFlags } from "@/lib/db/schema";
import { prepareTestDb, resetTestDb } from "@/test/db";
import { registerSource, upsertObservation } from "@/lib/store";
import { getLibrary } from "@/lib/library";

beforeAll(prepareTestDb);
afterAll(closeDb);
beforeEach(async () => {
  await resetTestDb();
  await registerSource({
    code: "eia",
    name: "EIA",
    pageUrl: "https://www.eia.gov/page",
    license: "Public domain",
    schedule: "Weekdays",
    timezone: "America/New_York",
  });
  await registerSource({
    code: "usda",
    name: "USDA",
    pageUrl: "https://www.nass.usda.gov/Quick_Stats/",
    license: "CC0",
    schedule: "Weekly",
    timezone: "America/Chicago",
  });
});

const put = (seriesCode: string, sourceCode: string, obsDate: string, value = 1) =>
  upsertObservation({ seriesCode, obsDate, value, sourceCode, collectedAt: `${obsDate}T20:00:00Z` });

describe("getLibrary", () => {
  it("returns one entry per series with its source name and link", async () => {
    await put("WTI", "eia", "2026-12-01");
    await put("CORN", "usda", "2026-12-01");
    const lib = await getLibrary();
    expect(lib).toHaveLength(2);
    const wti = lib.find((e) => e.seriesCode === "WTI");
    expect(wti?.sourceName).toBe("EIA");
    expect(wti?.pageUrl).toBe("https://www.eia.gov/page");
  });

  it("latestObsDate is the newest obsDate", async () => {
    await put("WTI", "eia", "2026-12-01");
    await put("WTI", "eia", "2026-12-03");
    await put("WTI", "eia", "2026-12-02");
    const [entry] = await getLibrary();
    expect(entry?.latestObsDate).toBe("2026-12-03");
    expect(entry?.lastCollectedAt).toBe("2026-12-03T20:00:00.000Z");
  });

  it("orders by source name then series name", async () => {
    await put("ZZ", "eia", "2026-12-01");
    await put("AA", "eia", "2026-12-01");
    await put("MM", "usda", "2026-12-01");
    const codes = (await getLibrary()).map((e) => e.seriesCode);
    expect(codes).toEqual(["AA", "ZZ", "MM"]);
  });

  it("a series whose source has a badlink flag is excluded", async () => {
    await put("WTI", "eia", "2026-12-01");
    await put("CORN", "usda", "2026-12-01");
    await getDb().insert(dataFlags).values({
      kind: "badlink",
      detail: "usda",
      createdAt: "2026-12-02 00:00:00",
    });
    const lib = await getLibrary();
    expect(lib.map((e) => e.seriesCode)).toEqual(["WTI"]);
  });
});
