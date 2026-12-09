import { getPool } from "@/lib/db/client";
import { dailyOptionsFromEnv, runDaily } from "@/lib/daily";
import { isAuthorized } from "@/lib/healthCheck";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const LOCK = "predictoq_daily";

async function handle(request: Request): Promise<Response> {
  if (!isAuthorized(request.headers.get("x-cron-token"), process.env.CRON_TOKEN)) {
    return Response.json({ status: "forbidden" }, { status: 403 });
  }

  // One run at a time: a second call while one is running is refused, not queued.
  const conn = await getPool().getConnection();
  try {
    const [rows] = await conn.query("SELECT GET_LOCK(?, 0) AS got", [LOCK]);
    if ((rows as { got: number }[])[0]?.got !== 1) {
      return Response.json({ status: "busy" }, { status: 409 });
    }
    try {
      const out = await runDaily(dailyOptionsFromEnv());
      return Response.json(
        {
          status: out.ok ? "ok" : "failed",
          newFlags: out.newFlags,
          telegramSent: out.telegramSent,
          picks: out.picks,
          collectors: out.results.map((r) => ({ name: r.collector, status: r.status, rowsAdded: r.rowsAdded })),
        },
        { status: out.ok ? 200 : 500, headers: { "cache-control": "no-store" } },
      );
    } finally {
      await conn.query("SELECT RELEASE_LOCK(?)", [LOCK]);
    }
  } finally {
    conn.release();
  }
}

export const GET = handle;
export const POST = handle;
