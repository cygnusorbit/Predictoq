import { existsSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { closeDb, getDb } from "../src/lib/db/client";
import { users } from "../src/lib/db/schema";

// Last-resort recovery when the only Owner lost both the phone and the recovery codes.
// Run on a machine that can reach the database: TARGET_EMAIL=you@example.com npm run reset-two-step
if (existsSync(".env")) process.loadEnvFile(".env");

const email = (process.env.TARGET_EMAIL ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("TARGET_EMAIL is not a valid email");

const db = getDb();
const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
if (!row) throw new Error(`No user with email ${email}`);
await db.update(users).set({ totpEnabled: 0, totpSecret: null, totpLastStep: null, recoveryHashes: null, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, row.id));
console.log(`Two-step reset for ${email}. They set it up again at the next sign-in.`);
await closeDb();
