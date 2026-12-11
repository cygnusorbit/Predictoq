import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

/** Ends every session of a user on every device: their cookies no longer match the stored version. */
export async function endAllSessions(uid: number): Promise<void> {
  await getDb().update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, uid));
}
