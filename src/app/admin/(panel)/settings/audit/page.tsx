import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";
import { requirePermission } from "@/lib/auth/current";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  await requirePermission("audit.view");
  const t = await getT();
  const rows = await getDb().select().from(auditLog).orderBy(desc(auditLog.id)).limit(200).catch((): (typeof auditLog.$inferSelect)[] => []);
  return (
    <div className="stack">
      <h2>{tr(t, "admin.audit.title", "Audit log")}</h2>
      <p className="muted">{tr(t, "admin.audit.intro", "Newest first. The app can add entries but cannot edit or delete them.")}</p>
      <section className="panel">
        {rows.length === 0 ? (
          <div className="empty">{tr(t, "admin.audit.empty", "No entries yet.")}</div>
        ) : (
          <div className="tablewrap">
            <table className="table">
              <thead><tr><th>{tr(t, "admin.audit.col.time", "Time (UTC)")}</th><th>{tr(t, "admin.audit.col.who", "Who")}</th><th>{tr(t, "admin.audit.col.action", "Action")}</th><th>{tr(t, "admin.audit.col.target", "Target")}</th><th>{tr(t, "admin.audit.col.detail", "Detail")}</th></tr></thead>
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
