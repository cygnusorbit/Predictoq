import Link from "next/link";
import { requireMember } from "@/lib/auth/member";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { getSettingValues } from "@/lib/settings";
import { memberSignOut, memberSignOutEverywhere } from "./actions";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const [member, t, s] = await Promise.all([requireMember("/account"), getT(), getSettingValues()]);
  const dashOn = s["dashboard.on"] === "1";
  return (
    <div className="stack" style={{ maxWidth: 480 }}>
      <h1>{t("app.account.title")}</h1>
      <section className="panel stack">
        <div><div className="muted">{t("app.account.name")}</div><strong>{member.name}</strong></div>
        <div><div className="muted">{t("app.account.type")}</div><span className="badge">{t(member.kind === "team" ? "app.account.typeTeam" : "app.account.typeMember")}</span></div>
        {member.kind === "team" ? (
          <p className="muted navline">{t("app.account.teamNote")} <Link href="/admin/profile">{t("app.account.teamProfile")}</Link></p>
        ) : null}
        {dashOn ? <p><Link className="btn primary" href="/dashboard">{tr(t, "app.nav.dashboard", "My Dashboard")}</Link></p> : null}
        <form action={memberSignOut}>
          <button type="submit" className="btn">{t("app.account.signOut")}</button>
        </form>
      </section>
      <section className="panel stack">
        <h2>{t("app.account.devicesTitle")}</h2>
        <p className="muted">{t("app.account.devicesHelp")}</p>
        <form action={memberSignOutEverywhere}>
          <button type="submit" className="btn danger">{t("app.account.signOutAll")}</button>
        </form>
      </section>
    </div>
  );
}
