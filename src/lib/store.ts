import { and, asc, desc, eq, lte } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  dataFlags,
  observationRevisions,
  observations,
  series,
  sources,
} from "@/lib/db/schema";
import { fromDbTime, toDbTime } from "@/lib/time";

export class InvalidSourceUrl extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSourceUrl";
  }
}

export class UnknownSource extends Error {
  constructor(code: string) {
    super(`Unknown source: ${code}`);
    this.name = "UnknownSource";
  }
}

export type SourceInput = {
  code: string;
  name: string;
  pageUrl: string;
  license: string;
  schedule: string;
  timezone: string;
};

export type ObservationInput = {
  seriesCode: string;
  obsDate: string;
  value: number;
  sourceCode: string;
  collectedAt: string;
};

const FORBIDDEN_IN_URL = ["key=", "token=", "apikey", "api_key", "secret"];

export function assertSafePageUrl(pageUrl: string): void {
  const url = pageUrl.trim();
  if (!url.startsWith("https://")) {
    throw new InvalidSourceUrl("pageUrl must start with https://");
  }
  const lower = url.toLowerCase();
  if (FORBIDDEN_IN_URL.some((bad) => lower.includes(bad))) {
    throw new InvalidSourceUrl("pageUrl must not contain a key, token or secret");
  }
}

export async function registerSource(s: SourceInput): Promise<void> {
  assertSafePageUrl(s.pageUrl);
  await getDb()
    .insert(sources)
    .values(s)
    .onDuplicateKeyUpdate({
      set: {
        name: s.name,
        pageUrl: s.pageUrl,
        license: s.license,
        schedule: s.schedule,
        timezone: s.timezone,
      },
    });
}

const six = (n: number | string): string => Number(n).toFixed(6);

export async function upsertObservation(
  o: ObservationInput,
): Promise<"added" | "unchanged" | "revised"> {
  const db = getDb();
  const [source] = await db.select().from(sources).where(eq(sources.code, o.sourceCode)).limit(1);
  if (!source) throw new UnknownSource(o.sourceCode);

  let [serie] = await db.select().from(series).where(eq(series.code, o.seriesCode)).limit(1);
  if (!serie) {
    await db.insert(series).values({ code: o.seriesCode, name: o.seriesCode, sourceId: source.id });
    [serie] = await db.select().from(series).where(eq(series.code, o.seriesCode)).limit(1);
  }
  if (!serie) throw new Error(`Could not create series ${o.seriesCode}`);

  const value = six(o.value);
  const collectedAt = toDbTime(o.collectedAt);

  const [existing] = await db
    .select()
    .from(observations)
    .where(
      and(
        eq(observations.seriesId, serie.id),
        eq(observations.obsDate, o.obsDate),
        eq(observations.sourceId, source.id),
      ),
    )
    .limit(1);

  if (!existing) {
    await db.insert(observations).values({
      seriesId: serie.id,
      obsDate: o.obsDate,
      value,
      sourceId: source.id,
      collectedAt,
    });
    return "added";
  }

  if (six(existing.value) === value) return "unchanged";

  const [lastRevision] = await db
    .select()
    .from(observationRevisions)
    .where(eq(observationRevisions.observationId, existing.id))
    .orderBy(desc(observationRevisions.id))
    .limit(1);
  if (lastRevision && six(lastRevision.newValue) === value) return "unchanged";

  // Keep the first value. Record what the source says now, and flag it.
  await db.insert(observationRevisions).values({
    observationId: existing.id,
    oldValue: existing.value,
    newValue: value,
    seenAt: collectedAt,
  });
  await db.insert(dataFlags).values({
    seriesId: serie.id,
    obsDate: o.obsDate,
    kind: "revision",
    detail: `${six(existing.value)} -> ${value}`,
    createdAt: collectedAt,
  });
  return "revised";
}

export async function asOf(seriesCode: string, asOfTime: string): Promise<ObservationInput[]> {
  const rows = await getDb()
    .select({
      obsDate: observations.obsDate,
      value: observations.value,
      collectedAt: observations.collectedAt,
      sourceCode: sources.code,
      seriesCode: series.code,
    })
    .from(observations)
    .innerJoin(series, eq(series.id, observations.seriesId))
    .innerJoin(sources, eq(sources.id, observations.sourceId))
    .where(and(eq(series.code, seriesCode), lte(observations.collectedAt, toDbTime(asOfTime))))
    .orderBy(asc(observations.obsDate));
  return rows.map((r) => ({
    seriesCode: r.seriesCode,
    obsDate: r.obsDate,
    value: Number(r.value),
    sourceCode: r.sourceCode,
    collectedAt: fromDbTime(r.collectedAt),
  }));
}
