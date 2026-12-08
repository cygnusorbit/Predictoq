import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { collectorRuns, sources } from "@/lib/db/schema";
import { UnknownSource, upsertObservation } from "@/lib/store";
import { toDbTime } from "@/lib/time";
import type { Collector, CollectorResult } from "@/lib/collectors/types";

async function runOne(collector: Collector, now: Date): Promise<CollectorResult> {
  const db = getDb();
  const startedAt = toDbTime(now.toISOString());
  const [run] = await db.insert(collectorRuns).values({
    collector: collector.code,
    startedAt,
    status: "running",
  });
  const runId = run.insertId;

  let result: CollectorResult;
  try {
    const rows = await collector.collect(now);

    // Check every source first so a bad row means nothing is written at all.
    const codes = [...new Set(rows.map((r) => r.sourceCode))];
    if (codes.length > 0) {
      const known = await db.select({ code: sources.code }).from(sources).where(inArray(sources.code, codes));
      const knownCodes = new Set(known.map((k) => k.code));
      const missing = codes.find((c) => !knownCodes.has(c));
      if (missing) throw new UnknownSource(missing);
    }

    let added = 0;
    for (const row of rows) {
      if ((await upsertObservation(row)) === "added") added++;
    }
    result = { collector: collector.code, status: "ok", rowsAdded: added, message: `${rows.length} rows seen` };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    result = { collector: collector.code, status: "failed", rowsAdded: 0, message };
  }

  await db
    .update(collectorRuns)
    .set({
      finishedAt: toDbTime(new Date().toISOString()),
      status: result.status,
      rowsAdded: result.rowsAdded,
      message: result.message,
    })
    .where(eq(collectorRuns.id, runId));
  return result;
}

export async function runCollectors(collectors: Collector[], now: Date): Promise<CollectorResult[]> {
  const results: CollectorResult[] = [];
  for (const c of collectors) results.push(await runOne(c, now));
  return results;
}
