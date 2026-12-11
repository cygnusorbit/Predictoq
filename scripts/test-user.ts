import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { closeDb, getDb } from "../src/lib/db/client";
import { users } from "../src/lib/db/schema";
import { hashPassword } from "../src/lib/auth/password";
import { toDbTime } from "../src/lib/time";

// A throwaway team member for testing role change, suspend and the last-Owner guard.
//   npx tsx scripts/test-user.ts create   -> makes (or resets) the account and prints a random password
//   npx tsx scripts/test-user.ts remove   -> deletes the account
if (existsSync(".env")) process.loadEnvFile(".env");

const EMAIL = "throwaway.test@example.com";
const mode = process.argv[2];
if (mode !== "create" && mode !== "remove") throw new Error("Use: create or remove");

const db = getDb();
const [existing] = await db.select().from(users).where(eq(users.email, EMAIL)).limit(1);

if (mode === "remove") {
  if (existing) await db.delete(users).where(eq(users.id, existing.id));
  console.log(existing ? `Removed ${EMAIL}.` : `${EMAIL} did not exist.`);
} else {
  const password = randomBytes(18).toString("base64url");
  if (existing) {
    await db.update(users).set({ role: "editor", status: "active", passwordHash: hashPassword(password), totpEnabled: 0, totpSecret: null, totpLastStep: null, recoveryHashes: null, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, existing.id));
  } else {
    await db.insert(users).values({ email: EMAIL, name: "Throwaway Test", role: "editor", status: "active", passwordHash: hashPassword(password), createdAt: toDbTime(new Date().toISOString()) });
  }
  console.log(`Account: ${EMAIL}\nRole: editor\nPassword (only shown here): ${password}`);
}
await closeDb();
