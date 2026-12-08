// Loads .env.test (a separate predictor_test database) before any test runs.
import { existsSync } from "node:fs";

if (existsSync(".env.test")) process.loadEnvFile(".env.test");
