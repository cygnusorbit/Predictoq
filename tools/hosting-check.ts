// Run on the hosting (SSH) and once from a cron job:  npx tsx tools/hosting-check.ts
import { existsSync } from "node:fs";
import mysql from "mysql2/promise";

if (existsSync(".env")) process.loadEnvFile(".env");

const report: Record<string, unknown> = {
  node: process.version,
  platform: process.platform,
  memoryMB: Math.round(process.memoryUsage().rss / 1e6),
  time: new Date().toISOString(),
};

try {
  const res = await fetch("https://api.eia.gov", { method: "HEAD" });
  report.eiaReachable = res.status < 500;
  report.eiaStatus = res.status;
} catch {
  report.eiaReachable = false;
}

try {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? "3306"),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME,
  });
  const [rows] = await conn.query("SELECT VERSION() AS v");
  report.mysql = (rows as { v: string }[])[0]?.v;
  await conn.end();
} catch (e) {
  report.mysqlError = e instanceof Error ? e.message : "connection failed";
}

console.log(JSON.stringify(report, null, 2));
