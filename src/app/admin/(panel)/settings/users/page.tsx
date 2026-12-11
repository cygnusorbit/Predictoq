import { asc } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { requirePermission } from "@/lib/auth/current";
import { auditName } from "@/lib/auth/memberRules";
import { can, ROLES } from "@/lib/auth/roles";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { changeRole, createUser, deleteUser, resetTwoStep, setStatus, signOutUser } from "./actions";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, { text: string; bad: boolean }> = {
  created: { text: "Team member added.", bad: false },
  saved: { text: "Saved.", bad: false },
  reset: { text: "Two-step reset. They set it up again at their next sign-in.", bad: false },
  signedout: { text: "Signed out on every device. They need to sign in again.", bad: false },
  invalid: { text: "That input is not valid.", bad: true },
  shortpw: { text: "The password must have at least 12 characters.", bad: true },
  exists: { text: "That email already exists.", bad: true },
  self: { text: "You cannot change your own role or status.", bad: true },
  lastowner: { text: "There must always be at least one active Owner.", bad: true },
  deleted: { text: "Team member deleted.", bad: false },
  hascontent: { text: "This member's name is on pages or menu items, so the account cannot be deleted. Suspend it instead: the name stays on their work.", bad: true },
};

const TEAM_ROLES = ROLES.filter((r) => r !== "customer");

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ msg?: string; view?: string; confirm?: string }> }) {
  const me = await requirePermission("users.view");
  const { msg, view, confirm } = await searchParams;
  const t = await getT();
  const roleName = (r: string): string => tr(t, `admin.users.role.${r}`, r);
  const statusName = (s: string): string => tr(t, `admin.users.statusValue.${s}`, s);
  const found = msg ? MESSAGES[msg] : undefined;
  const flash = found && msg ? { ...found, text: tr(t, `admin.users.msg.${msg}`, found.text) } : undefined;
  const manage = can(me.role, "users.manage");
  // ?view=add is the "Add team member" tab; only members who may add people get it.
  if (view === "add" && !manage) redirect("/admin/settings/users");
  const adding = view === "add";
  const rows = await getDb().select().from(users).orderBy(asc(users.id)).catch((): (typeof users.$inferSelect)[] => []);
  // ?confirm=<id> asks before a Delete (Owner only; never yourself or a customer account).
  const confirming = manage && !adding && confirm ? rows.find((u) => String(u.id) === confirm && u.id !== me.id && u.role !== "customer") : undefined;
  return (
    <div className="stack">
      <h2>{adding ? tr(t, "admin.users.addTitle", "Add team member") : tr(t, "admin.users.membersTitle", "Team members")}</h2>
      {flash ? <div className={`notice ${flash.bad ? "bad" : "good"}`} role="status">{flash.text}</div> : null}
      {confirming ? (
        <section className="panel stack">
          <h3>{tr(t, "admin.users.deleteTitle", "Delete {email}?", { email: auditName(confirming) })}</h3>
          <p className="muted">{tr(t, "admin.users.deleteHelp", "The account is removed for good. This cannot be undone. Their audit log entries stay. Suspend instead if they may come back.")}</p>
          <div className="row">
            <form action={deleteUser}>
              <input type="hidden" name="id" value={confirming.id} />
              <button type="submit" className="btn danger">{tr(t, "admin.users.deleteNow", "Delete the member")}</button>
            </form>
            <Link href="/admin/settings/users" className="btn">{tr(t, "admin.users.keep", "Keep it")}</Link>
          </div>
        </section>
      ) : null}
      {adding ? null : (
      <section className="panel">
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>{tr(t, "admin.users.col.email", "Email")}</th><th>{tr(t, "admin.users.col.name", "Name")}</th><th>{tr(t, "admin.users.col.role", "Role")}</th><th>{tr(t, "admin.users.col.status", "Status")}</th><th>{tr(t, "admin.users.col.twoStep", "Two-step")}</th><th>{tr(t, "admin.users.col.lastLogin", "Last sign-in (UTC)")}</th>{manage ? <th>{tr(t, "admin.users.col.actions", "Actions")}</th> : null}</tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>{auditName(u)}</td>
                  <td>{u.name}</td>
                  <td>
                    {manage && u.id !== me.id && u.role !== "customer" ? (
                      <form action={changeRole} className="row">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue={u.role} className="input" aria-label={tr(t, "admin.users.roleFor", "Role for {email}", { email: auditName(u) })}>
                          {TEAM_ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                        </select>
                        <button type="submit" className="btn">{tr(t, "admin.users.save", "Save")}</button>
                      </form>
                    ) : (
                      <span className="badge">{roleName(u.role)}</span>
                    )}
                  </td>
                  <td>
                    {manage && u.id !== me.id ? (
                      <form action={setStatus} className="row">
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="status" value={u.status === "active" ? "suspended" : "active"} />
                        <span className={`badge ${u.status === "active" ? "good" : "warn"}`}>{statusName(u.status)}</span>
                        <button type="submit" className="btn">{u.status === "active" ? tr(t, "admin.users.suspend", "Suspend") : tr(t, "admin.users.activate", "Activate")}</button>
                      </form>
                    ) : (
                      <span className={`badge ${u.status === "active" ? "good" : "warn"}`}>{statusName(u.status)}</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${u.totpEnabled === 1 ? "good" : "warn"}`}>{u.totpEnabled === 1 ? tr(t, "admin.users.on", "on") : tr(t, "admin.users.off", "off")}</span>
                    {manage && u.id !== me.id && u.totpEnabled === 1 ? (
                      <form action={resetTwoStep} className="row">
                        <input type="hidden" name="id" value={u.id} />
                        <button type="submit" className="btn">{tr(t, "admin.users.reset", "Reset")}</button>
                      </form>
                    ) : null}
                  </td>
                  <td className="muted nowrap">{u.lastLoginAt ?? "-"}</td>
                  {manage ? (
                    <td>
                      {u.id !== me.id && u.role !== "customer" ? (
                        <div className="row" style={{ flexWrap: "nowrap" }}>
                          <form action={signOutUser}>
                            <input type="hidden" name="id" value={u.id} />
                            <button type="submit" className="btn" aria-label={tr(t, "admin.users.signOutFor", "Sign out {email} on every device", { email: auditName(u) })}>{tr(t, "admin.users.signOut", "Sign out")}</button>
                          </form>
                          <Link href={`/admin/settings/users?confirm=${u.id}`} className="btn danger" aria-label={tr(t, "admin.users.deleteFor", "Delete {email}", { email: auditName(u) })}>{tr(t, "admin.users.delete", "Delete")}</Link>
                        </div>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}
      {adding ? (
        <section className="panel">
          <form action={createUser} className="stack" style={{ maxWidth: 420 }}>
            <div className="field"><label htmlFor="n-email">{tr(t, "admin.users.col.email", "Email")}</label><input id="n-email" name="email" type="email" className="input" required /></div>
            <div className="field"><label htmlFor="n-name">{tr(t, "admin.users.col.name", "Name")}</label><input id="n-name" name="name" className="input" /></div>
            <div className="field"><label htmlFor="n-role">{tr(t, "admin.users.col.role", "Role")}</label>
              <select id="n-role" name="role" className="input" defaultValue="editor">
                {TEAM_ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="n-pw">{tr(t, "admin.users.tempPassword", "Temporary password (12+ characters)")}</label><input id="n-pw" name="password" type="password" autoComplete="new-password" minLength={12} className="input" required /></div>
            <button type="submit" className="btn primary">{tr(t, "admin.users.add", "Add")}</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
