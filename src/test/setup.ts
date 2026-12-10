// Loads .env.test (a separate predictor_test database) before any test runs.
import { existsSync } from "node:fs";

if (existsSync(".env.test")) process.loadEnvFile(".env.test");

// A forgiving local MySQL lets bad rows through that the live one refuses. Test the strict behavior.
import { getPool } from "../lib/db/client";
import { assertTestDatabase } from "./guard";

assertTestDatabase();

getPool().on("connection", (conn) => {
  conn.query("SET SESSION sql_mode = CONCAT(@@sql_mode, ',STRICT_TRANS_TABLES')");
});
