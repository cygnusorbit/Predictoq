import type { ReactNode } from "react";
import Link from "next/link";
import { NavLink } from "@/components/NavLink";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { languageOverview } from "@/lib/languageOverview";
import { APP_VERSION } from "@/lib/version";
import { LangSwitch } from "@/components/LangSwitch";
import { UserIcon } from "@/components/Icons";
import { getLocale, getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requirePermission("admin.view");
  const locale = await getLocale();
  const t = await getT();
  const attention = can(user.role, "settings.edit") ? (await languageOverview()).attention : 0;
  return (
    <>
      <header className="topbar">
        <div className="brandstack">
          <Link href="/admin"><span className="wordmark">Predict<b>oq</b> {tr(t, "admin.shell.admin", "admin")}</span></Link>
          <span className="appver">v{APP_VERSION}</span>
        </div>
        <nav className="topnav" aria-label={tr(t, "admin.shell.navLabel", "Admin")} style={{ display: "flex", overflowX: "auto" }}>
          <NavLink href="/admin" exact>{tr(t, "admin.nav.overview", "Overview")}</NavLink>
          <NavLink href="/admin/settings">
            {tr(t, "admin.nav.settings", "Settings")}{attention > 0 ? <span className="attn-dot" role="img" aria-label={tr(t, "admin.nav.needAttention", "{n} need attention", { n: attention })} /> : null}
          </NavLink>
          {can(user.role, "settings.edit") ? <NavLink href="/admin/ticker">{tr(t, "admin.nav.ticker", "Ticker")}</NavLink> : null}
          {can(user.role, "pages.view") ? <NavLink href="/admin/pages">{tr(t, "admin.nav.pages", "Pages")}</NavLink> : null}
          {can(user.role, "pages.view") ? <NavLink href="/admin/posts">{tr(t, "admin.nav.posts", "Blog")}</NavLink> : null}
          {can(user.role, "pages.view") ? <NavLink href="/admin/sections">{tr(t, "admin.nav.sections", "Sections")}</NavLink> : null}
          {can(user.role, "pages.view") ? <NavLink href="/admin/media">{tr(t, "admin.nav.media", "Media")}</NavLink> : null}
          {can(user.role, "menus.edit") ? <NavLink href="/admin/menus">{tr(t, "admin.nav.menus", "Menus")}</NavLink> : null}
        </nav>
        <span className="grow" />
        <LangSwitch locale={locale} label={tr(t, "admin.shell.language", "Language")} />
        <Link href="/admin/profile" className="btn" title={tr(t, "admin.shell.profile", "Your profile")}><UserIcon />{tr(t, `admin.roles.${user.role}`, user.role)}</Link>
        <form action={signOut}><button type="submit" className="btn">{tr(t, "admin.shell.signOut", "Sign out")}</button></form>
      </header>
      <main className="main" style={{ paddingBottom: "var(--sp-6)" }}>{children}</main>
    </>
  );
}
