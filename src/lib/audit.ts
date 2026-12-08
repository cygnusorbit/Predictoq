import { getDb } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";
import { toDbTime } from "@/lib/time";

/** Append-only. There is no update or delete path in the app. */
export async function writeAudit(actor: string, action: string, target = "", detail?: string): Promise<void> {
  try {
    await getDb().insert(auditLog).values({
      at: toDbTime(new Date().toISOString()),
      actor: actor.slice(0, 200),
      action: action.slice(0, 60),
      target: target.slice(0, 200),
      detail: detail ?? null,
    });
  } catch {
    // Never block a sign-in or a save because the log is unavailable.
  }
}
