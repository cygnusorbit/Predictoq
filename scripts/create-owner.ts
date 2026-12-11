import { existsSync } from "node:fs";
import { eq, sql } from "drizzle-orm";
import { closeDb, getDb } from "../src/lib/db/client";
import { users } from "../src/lib/db/schema";
import { hashPassword } from "../src/lib/auth/password";
import { toDbTime } from "../src/lib/time";

if (existsSync(".env")) process.loadEnvFile(".env");

const email = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
const name = (process.env.OWNER_NAME ?? "Owner").trim();
const password = process.env.OWNER_PASSWORD ?? "";

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("OWNER_EMAIL is not a valid email");
if (password.length < 12) throw new Error("OWNER_PASSWORD must have at least 12 characters");

const db = getDb();
const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
if (existing) {
  await db.update(users).set({ role: "owner", status: "active", passwordHash: hashPassword(password), sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, existing.id));
  console.log(`Updated ${email}: role owner, new password set, signed out everywhere.`);
} else {
  await db.insert(users).values({
    email,
    name,
    role: "owner",
    status: "active",
    passwordHash: hashPassword(password),
    createdAt: toDbTime(new Date().toISOString()),
  });
  console.log(`Created owner ${email}.`);
}
await closeDb();
