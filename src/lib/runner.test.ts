import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/lib/db/client";
import { collectorRuns, observations } from "@/lib/db/schema";
import { prepareTestDb, resetTestDb } from "@/test/db";
import { registerSource, type ObservationInput } from "@/lib/store";
import { SourceUnavailable } from "@/lib/http";
import { runCollectors } from "@/lib/runner";
import type { Collector } from "@/lib/collectors/types";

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
});

const NOW = new Date("2026-12-08T10:00:00Z");

const row = (obsDate: string, value: number, sourceCode = "eia"): ObservationInput => ({
  seriesCode: "WTI",
  obsDate,
  value,
  sourceCode,
  collectedAt: NOW.toISOString(),
});

const good = (code = "good", rows = [row("2026-12-01", 70), row("2026-12-02", 71)]): Collector => ({
  code,
  collect: async () => rows,
});

const broken = (code = "broken"): Collector => ({
  code,
  collect: async () => {
    throw new SourceUnavailable("Source unavailable after 3 tries: HTTP 500");
  },
});

describe("runCollectors", () => {
  it("adds rows and logs an ok run", async () => {
    const [r] = await runCollectors([good()], NOW);
    expect(r).toMatchObject({ collector: "good", status: "ok", rowsAdded: 2 });
    expect(await getDb().select().from(observations)).toHaveLength(2);
    const runs = await getDb().select().from(collectorRuns);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.status).toBe("ok");
  });

  it("a failed collector writes no rows and is reported", async () => {
    const [r] = await runCollectors([broken()], NOW);
    expect(r?.status).toBe("failed");
    expect(r?.message).toContain("Source unavailable");
    expect(await getDb().select().from(observations)).toHaveLength(0);
    const runs = await getDb().select().from(collectorRuns);
    expect(runs[0]?.status).toBe("failed");
  });

  it("one failure does not stop the others", async () => {
    const results = await runCollectors([broken(), good()], NOW);
    expect(results.map((r) => r.status)).toEqual(["failed", "ok"]);
    expect(await getDb().select().from(observations)).toHaveLength(2);
  });

  it("running twice adds nothing the second time", async () => {
    await runCollectors([good()], NOW);
    const [second] = await runCollectors([good()], NOW);
    expect(second?.rowsAdded).toBe(0);
    expect(await getDb().select().from(observations)).toHaveLength(2);
  });

  it("a collector that returns an unregistered sourceCode is reported as failed and writes nothing", async () => {
    const mixed = good("mixed", [row("2026-12-01", 70), row("2026-12-02", 71, "nope")]);
    const [r] = await runCollectors([mixed], NOW);
    expect(r?.status).toBe("failed");
    expect(await getDb().select().from(observations)).toHaveLength(0);
  });

  it("an unexpected error in one collector is reported, not thrown", async () => {
    const odd: Collector = {
      code: "odd",
      collect: async () => {
        throw new TypeError("garbled page");
      },
    };
    const results = await runCollectors([odd, good()], NOW);
    expect(results.map((r) => r.status)).toEqual(["failed", "ok"]);
  });
});
