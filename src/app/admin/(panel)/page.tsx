import { desc, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { collectorRuns } from "@/lib/db/schema";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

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
  const t = await getT();
  const [seriesN, obsN, flagsN, usersN] = await Promise.all([count("series"), count("observations"), count("data_flags"), count("users")]);
  const runs = await getDb().select().from(collectorRuns).orderBy(desc(collectorRuns.id)).limit(10).catch((): (typeof collectorRuns.$inferSelect)[] => []);
  return (
    <div className="stack">
      <h1>{tr(t, "admin.overview.title", "Overview")}</h1>
      {denied ? <div className="notice bad" role="alert">{tr(t, "admin.overview.denied", "Your role cannot open that page.")}</div> : null}
      <div className="grid three">
        <div className="panel"><div className="muted">{tr(t, "admin.overview.series", "Series")}</div><h2 className="num" style={{ textAlign: "left" }}>{seriesN}</h2></div>
        <div className="panel"><div className="muted">{tr(t, "admin.overview.observations", "Observations")}</div><h2 className="num" style={{ textAlign: "left" }}>{obsN.toLocaleString("en-US")}</h2></div>
        <div className="panel"><div className="muted">{tr(t, "admin.overview.flagsUsers", "Data flags · Users")}</div><h2 className="num" style={{ textAlign: "left" }}>{flagsN} · {usersN}</h2></div>
      </div>
      <section className="panel">
        <h2>{tr(t, "admin.overview.runsTitle", "Recent collector runs")}</h2>
        {runs.length === 0 ? (
          <div className="empty">{tr(t, "admin.overview.noRuns", "No runs yet.")}</div>
        ) : (
          <div className="tablewrap">
            <table className="table">
              <thead><tr><th>{tr(t, "admin.overview.colCollector", "Collector")}</th><th>{tr(t, "admin.overview.colStarted", "Started (UTC)")}</th><th>{tr(t, "admin.overview.colStatus", "Status")}</th><th className="num">{tr(t, "admin.overview.colNewRows", "New rows")}</th><th>{tr(t, "admin.overview.colMessage", "Message")}</th></tr></thead>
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
