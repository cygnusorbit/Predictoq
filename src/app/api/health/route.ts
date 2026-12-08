import pkg from "../../../../package.json";
import { getPool } from "@/lib/db/client";
import { buildHealth, isAuthorized } from "@/lib/healthCheck";

export const dynamic = "force-dynamic";

async function checkDb(): Promise<void> {
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000));
  await Promise.race([getPool().query("SELECT 1"), timeout]);
}

export async function GET(request: Request): Promise<Response> {
  const detailed = isAuthorized(request.headers.get("x-health-token"), process.env.HEALTH_TOKEN);
  const body = await buildHealth({ detailed, version: pkg.version, checkDb });
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}
