import { desc, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { collectorRuns } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

type Count = { n: number | string };

async function count(table: string): Promise<number> {
  try {
    const [rows] = await getDb().execute(sql.raw(`SELECT COUNT(*) AS n FROM ${table}`));
    return Number((rows as unknown as Count[])[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

export default async function AdminOverview({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const [seriesN, obsN, flagsN, usersN] = await Promise.all([count("series"), count("observations"), count("data_flags"), count("users")]);
  const runs = await getDb().select().from(collectorRuns).orderBy(desc(collectorRuns.id)).limit(10).catch((): (typeof collectorRuns.$inferSelect)[] => []);
  return (
    <div className="stack">
      <h1>Overview</h1>
      {denied ? <div className="notice bad" role="alert">Your role cannot open that page.</div> : null}
      <div className="grid three">
        <div className="panel"><div className="muted">Series</div><h2 className="num" style={{ textAlign: "left" }}>{seriesN}</h2></div>
        <div className="panel"><div className="muted">Observations</div><h2 className="num" style={{ textAlign: "left" }}>{obsN.toLocaleString("en-US")}</h2></div>
        <div className="panel"><div className="muted">Data flags · Users</div><h2 className="num" style={{ textAlign: "left" }}>{flagsN} · {usersN}</h2></div>
      </div>
      <section className="panel">
        <h2>Recent collector runs</h2>
        {runs.length === 0 ? (
          <div className="empty">No runs yet.</div>
        ) : (
          <div className="tablewrap">
            <table className="table">
              <thead><tr><th>Collector</th><th>Started (UTC)</th><th>Status</th><th className="num">New rows</th><th>Message</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td>{r.collector}</td>
                    <td className="muted">{r.startedAt}</td>
                    <td><span className={`badge ${r.status === "ok" ? "good" : "bad"}`}>{r.status}</span></td>
                    <td className="num">{r.rowsAdded}</td>
                    <td className="muted">{r.message ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
