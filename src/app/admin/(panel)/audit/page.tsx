import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";
import { requirePermission } from "@/lib/auth/current";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  await requirePermission("audit.view");
  const rows = await getDb().select().from(auditLog).orderBy(desc(auditLog.id)).limit(200).catch((): (typeof auditLog.$inferSelect)[] => []);
  return (
    <div className="stack">
      <h1>Audit log</h1>
      <p className="muted">Newest first. The app can add entries but cannot edit or delete them.</p>
      <section className="panel">
        {rows.length === 0 ? (
          <div className="empty">No entries yet.</div>
        ) : (
          <div className="tablewrap">
            <table className="table">
              <thead><tr><th>Time (UTC)</th><th>Who</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="muted nowrap">{r.at}</td>
                    <td>{r.actor}</td>
                    <td><span className="badge">{r.action}</span></td>
                    <td>{r.target}</td>
                    <td className="muted nowrap">{r.detail ?? ""}</td>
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
