import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { signOutEverywhere } from "./actions";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  const t = await getT();
  return (
    <div className="stack">
      <h1>{tr(t, "admin.profile.title", "Your profile")}</h1>
      <section className="panel stack">
        <div><div className="muted">{tr(t, "admin.profile.name", "Name")}</div><strong>{user.name}</strong></div>
        <div><div className="muted">{tr(t, "admin.profile.email", "Email")}</div><strong>{user.email}</strong></div>
        <div><div className="muted">{tr(t, "admin.profile.role", "Role")}</div><span className="badge">{tr(t, `admin.roles.${user.role}`, user.role)}</span></div>
        <div><div className="muted">{tr(t, "admin.profile.twoStep", "Two-step sign-in")}</div><strong>{user.totpEnabled ? tr(t, "admin.profile.on", "On") : tr(t, "admin.profile.off", "Off")}</strong></div>
        <p><Link href="/admin/security" className="btn">{tr(t, "admin.profile.security", "Security settings")}</Link></p>
      </section>
      <section className="panel stack">
        <h2>{tr(t, "admin.profile.devicesTitle", "Signed-in devices")}</h2>
        <p className="muted">{tr(t, "admin.profile.devicesHelp", "Ends every sign-in on every device and browser, including \"Keep me signed in\" ones and this one. Use it when a device is lost or you signed in on a shared computer.")}</p>
        <form action={signOutEverywhere}>
          <button type="submit" className="btn danger">{tr(t, "admin.profile.signOutAll", "Sign out all devices")}</button>
        </form>
      </section>
    </div>
  );
}
