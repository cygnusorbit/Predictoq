import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

let pool: mysql.Pool | undefined;
let db: MySql2Database | undefined;

function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing environment variable ${name}`);
  return v;
}

export function getPool(): mysql.Pool {
  pool ??= mysql.createPool({
    host: env("DB_HOST", "localhost"),
    port: Number(env("DB_PORT", "3306")),
    user: env("DB_USER"),
    password: process.env.DB_PASSWORD ?? "",
    database: env("DB_NAME"),
    connectionLimit: Number(process.env.DB_CONNECTIONS ?? "3"),
    timezone: "Z",
    dateStrings: true,
  });
  return pool;
}

export function getDb(): MySql2Database {
  db ??= drizzle(getPool());
  return db;
}

export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
  db = undefined;
}
