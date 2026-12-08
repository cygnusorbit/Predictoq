import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/lib/db/client";
import { dataFlags, observationRevisions, observations, sources } from "@/lib/db/schema";
import { prepareTestDb, resetTestDb } from "@/test/db";
import {
  InvalidSourceUrl,
  UnknownSource,
  UnknownSeries,
  asOf,
  bulkAddObservations,
  registerSource,
  upsertObservation,
  type SourceInput,
} from "@/lib/store";

const SRC: SourceInput = {
  code: "eia",
  name: "U.S. Energy Information Administration",
  pageUrl: "https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm",
  license: "Public domain",
  schedule: "Weekdays",
  timezone: "America/New_York",
};

beforeAll(prepareTestDb);
afterAll(closeDb);
beforeEach(async () => {
  await resetTestDb();
  await registerSource(SRC);
});

const obs = (value: number, extra: Partial<Parameters<typeof upsertObservation>[0]> = {}) => ({
  seriesCode: "X",
  obsDate: "2026-12-01",
  value,
  sourceCode: "eia",
  collectedAt: "2026-12-02T00:00:00Z",
  ...extra,
});

describe("upsertObservation", () => {
  it("adds a new row", async () => {
    expect(await upsertObservation(obs(70.8))).toBe("added");
  });

  it("second upsert with the same value is unchanged", async () => {
    await upsertObservation(obs(70.8));
    expect(await upsertObservation(obs(70.8))).toBe("unchanged");
    expect(await getDb().select().from(observations)).toHaveLength(1);
  });

  it("a changed value keeps the first value and writes a revision", async () => {
    await upsertObservation(obs(70.8));
    expect(await upsertObservation(obs(71.2, { collectedAt: "2026-12-03T00:00:00Z" }))).toBe("revised");
    const rows = await getDb().select().from(observations);
    expect(Number(rows[0]?.value)).toBe(70.8);
    expect(await getDb().select().from(observationRevisions)).toHaveLength(1);
    const flags = await getDb().select().from(dataFlags).where(eq(dataFlags.kind, "revision"));
    expect(flags).toHaveLength(1);
  });

  it("seeing the same revised value again does not add another revision", async () => {
    await upsertObservation(obs(70.8));
    await upsertObservation(obs(71.2));
    expect(await upsertObservation(obs(71.2))).toBe("unchanged");
    expect(await getDb().select().from(observationRevisions)).toHaveLength(1);
  });

  it("throws UnknownSource for an unregistered source", async () => {
    await expect(upsertObservation(obs(1, { sourceCode: "nope" }))).rejects.toThrow(UnknownSource);
  });
});

describe("asOf", () => {
  it("hides reports collected later", async () => {
    await upsertObservation(obs(5, { obsDate: "2026-12-01", collectedAt: "2026-12-09T00:00:00Z" }));
    expect(await asOf("X", "2026-12-05T00:00:00Z")).toHaveLength(0);
    const later = await asOf("X", "2026-12-10T00:00:00Z");
    expect(later).toHaveLength(1);
    expect(later[0]?.obsDate).toBe("2026-12-01");
    expect(later[0]?.value).toBe(5);
  });

  it("orders by obsDate", async () => {
    await upsertObservation(obs(2, { obsDate: "2026-12-02" }));
    await upsertObservation(obs(1, { obsDate: "2026-12-01" }));
    const rows = await asOf("X", "2026-12-31T00:00:00Z");
    expect(rows.map((r) => r.obsDate)).toEqual(["2026-12-01", "2026-12-02"]);
  });
});

describe("registerSource", () => {
  it.each([
    ["empty", ""],
    ["http", "http://www.eia.gov/page"],
    ["api key", "https://api.eia.gov/v2/x?api_key=SECRET123"],
    ["token", "https://example.org/data?token=abc"],
    ["key=", "https://example.org/data?key=abc"],
    ["secret word", "https://example.org/Secret/page"],
  ])("rejects a pageUrl that is %s", async (_label, pageUrl) => {
    await expect(registerSource({ ...SRC, code: "bad", pageUrl })).rejects.toThrow(InvalidSourceUrl);
  });

  it("updates an existing source instead of duplicating it", async () => {
    await registerSource({ ...SRC, name: "EIA renamed" });
    const rows = await getDb().select().from(sources).where(eq(sources.code, "eia"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("EIA renamed");
  });
});

describe("bulkAddObservations", () => {
  beforeEach(async () => {
    await upsertObservation(obs(1, { obsDate: "2020-01-01" })); // creates series X
  });

  it("adds new rows, skips ones already stored and never changes stored values", async () => {
    const added = await bulkAddObservations([
      obs(999, { obsDate: "2020-01-01" }),
      obs(2, { obsDate: "2020-01-02" }),
      obs(3, { obsDate: "2020-01-03" }),
    ]);
    expect(added).toBe(2);
    const all = await getDb().select().from(observations);
    expect(all).toHaveLength(3);
    expect(all.find((o) => o.obsDate === "2020-01-01")?.value).toBe("1.000000");
    expect(await getDb().select().from(dataFlags)).toHaveLength(0);
  });

  it("is safe to run twice and works across chunk boundaries", async () => {
    const rows = Array.from({ length: 25 }, (_, i) =>
      obs(i, { obsDate: new Date(Date.UTC(2019, 0, 1 + i)).toISOString().slice(0, 10) }),
    );
    expect(await bulkAddObservations(rows, 10)).toBe(25);
    expect(await bulkAddObservations(rows, 10)).toBe(0);
  });

  it("writes nothing when a source or series is not registered", async () => {
    await expect(bulkAddObservations([obs(1, { obsDate: "2020-02-01", sourceCode: "nope" })])).rejects.toBeInstanceOf(UnknownSource);
    await expect(bulkAddObservations([obs(1, { obsDate: "2020-02-01", seriesCode: "NOPE" })])).rejects.toBeInstanceOf(UnknownSeries);
    expect(await getDb().select().from(observations)).toHaveLength(1);
  });

  it("returns 0 for an empty list", async () => {
    expect(await bulkAddObservations([])).toBe(0);
  });
});
