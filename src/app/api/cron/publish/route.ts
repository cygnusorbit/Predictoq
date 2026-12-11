import { runScheduled } from "@/lib/builder/scheduler";
import { isAuthorized } from "@/lib/healthCheck";

export const dynamic = "force-dynamic";

/** Publishes scheduled pages and posts that are due (Phase B7). Same token as the daily job (header x-cron-token). */
async function handle(request: Request): Promise<Response> {
  if (!isAuthorized(request.headers.get("x-cron-token"), process.env.CRON_TOKEN)) return Response.json({ status: "forbidden" }, { status: 403 });
  const out = await runScheduled();
  return Response.json({ status: "ok", ...out }, { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
