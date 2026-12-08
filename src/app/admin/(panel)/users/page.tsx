import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { requirePermission } from "@/lib/auth/current";
import { can, ROLES } from "@/lib/auth/roles";
import { changeRole, createUser, resetTwoStep, setStatus } from "./actions";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, { text: string; bad: boolean }> = {
  created: { text: "Team member added.", bad: false },
  saved: { text: "Saved.", bad: false },
  reset: { text: "Two-step reset. They set it up again at their next sign-in.", bad: false },
  invalid: { text: "That input is not valid.", bad: true },
  shortpw: { text: "The password must have at least 12 characters.", bad: true },
  exists: { text: "That email already exists.", bad: true },
  self: { text: "You cannot change your own role or status.", bad: true },
  lastowner: { text: "There must always be at least one active Owner.", bad: true },
};

const TEAM_ROLES = ROLES.filter((r) => r !== "customer");

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await requirePermission("users.view");
  const { msg } = await searchParams;
  const flash = msg ? MESSAGES[msg] : undefined;
  const manage = can(me.role, "users.manage");
  const rows = await getDb().select().from(users).orderBy(asc(users.id)).catch((): (typeof users.$inferSelect)[] => []);
  return (
    <div className="stack">
      <h1>Users</h1>
      {flash ? <div className={`notice ${flash.bad ? "bad" : "good"}`} role="status">{flash.text}</div> : null}
      <section className="panel">
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Two-step</th><th>Last sign-in (UTC)</th></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td>{u.name}</td>
                  <td>
                    {manage && u.id !== me.id && u.role !== "customer" ? (
                      <form action={changeRole} className="row">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue={u.role} className="input" aria-label={`Role for ${u.email}`}>
                          {TEAM_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                        <button type="submit" className="btn">Save</button>
                      </form>
                    ) : (
                      <span className="badge">{u.role}</span>
                    )}
                  </td>
                  <td>
                    {manage && u.id !== me.id ? (
                      <form action={setStatus} className="row">
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="status" value={u.status === "active" ? "suspended" : "active"} />
                        <span className={`badge ${u.status === "active" ? "good" : "warn"}`}>{u.status}</span>
                        <button type="submit" className="btn">{u.status === "active" ? "Suspend" : "Activate"}</button>
                      </form>
                    ) : (
                      <span className={`badge ${u.status === "active" ? "good" : "warn"}`}>{u.status}</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${u.totpEnabled === 1 ? "good" : "warn"}`}>{u.totpEnabled === 1 ? "on" : "off"}</span>
                    {manage && u.id !== me.id && u.totpEnabled === 1 ? (
                      <form action={resetTwoStep} className="row">
                        <input type="hidden" name="id" value={u.id} />
                        <button type="submit" className="btn">Reset</button>
                      </form>
                    ) : null}
                  </td>
                  <td className="muted">{u.lastLoginAt ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {manage ? (
        <section className="panel">
          <h2>Add team member</h2>
          <form action={createUser} className="stack" style={{ maxWidth: 420 }}>
            <div className="field"><label htmlFor="n-email">Email</label><input id="n-email" name="email" type="email" className="input" required /></div>
            <div className="field"><label htmlFor="n-name">Name</label><input id="n-name" name="name" className="input" /></div>
            <div className="field"><label htmlFor="n-role">Role</label>
              <select id="n-role" name="role" className="input" defaultValue="editor">
                {TEAM_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="n-pw">Temporary password (12+ characters)</label><input id="n-pw" name="password" type="password" autoComplete="new-password" minLength={12} className="input" required /></div>
            <button type="submit" className="btn primary">Add</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
