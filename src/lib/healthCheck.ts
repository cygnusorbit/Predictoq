import { timingSafeEqual } from "node:crypto";

export type HealthAnswer = { status: "ok" | "degraded"; version: string; db?: "ok" | "down" };

/** True only when a token is configured and the request sends exactly that token. */
export function isAuthorized(provided: string | null, expected: string | undefined): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Public answer: status and version. Detailed answer adds the database check (ok or down, never an error text). */
export async function buildHealth(opts: {
  detailed: boolean;
  version: string;
  checkDb: () => Promise<void>;
}): Promise<HealthAnswer> {
  if (!opts.detailed) return { status: "ok", version: opts.version };
  try {
    await opts.checkDb();
    return { status: "ok", version: opts.version, db: "ok" };
  } catch {
    return { status: "degraded", version: opts.version, db: "down" };
  }
}
