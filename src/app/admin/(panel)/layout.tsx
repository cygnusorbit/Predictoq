import type { ReactNode } from "react";
import Link from "next/link";
import { NavLink } from "@/components/NavLink";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { APP_VERSION } from "@/lib/version";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requirePermission("admin.view");
  return (
    <>
      <header className="topbar">
        <div className="brandstack">
          <Link href="/admin"><span className="wordmark">Predict<b>oq</b> admin</span></Link>
          <span className="appver">v{APP_VERSION}</span>
        </div>
        <nav className="topnav" aria-label="Admin" style={{ display: "flex", overflowX: "auto" }}>
          <NavLink href="/admin" exact>Overview</NavLink>
          {can(user.role, "users.view") ? <NavLink href="/admin/users">Users</NavLink> : null}
          {can(user.role, "settings.edit") ? <NavLink href="/admin/settings">Settings</NavLink> : null}
          {can(user.role, "settings.edit") ? <NavLink href="/admin/theme">Theme</NavLink> : null}
          {can(user.role, "settings.edit") ? <NavLink href="/admin/lottery-data">Lottery data</NavLink> : null}
          {can(user.role, "audit.view") ? <NavLink href="/admin/audit">Audit log</NavLink> : null}
          <NavLink href="/admin/security">Security</NavLink>
        </nav>
        <span className="grow" />
        <span className="muted">{user.email} · {user.role}</span>
        <form action={signOut}><button type="submit" className="btn">Sign out</button></form>
      </header>
      <main className="main" style={{ paddingBottom: "var(--sp-6)" }}>{children}</main>
    </>
  );
}
