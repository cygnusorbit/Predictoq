import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/current";
import { readSecret } from "@/lib/auth/session";
import { decryptSecret, otpauthUri } from "@/lib/auth/totp";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { signOut } from "../login/actions";
import { disableTwoStep, startEnrol } from "./actions";
import { ConfirmForm, RegenerateForm } from "./TwoStepForms";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, { key: string; fallback: string; bad: boolean }> = {
  off: { key: "admin.security.flash.off", fallback: "Two-step is off for your account.", bad: false },
  bad: { key: "admin.security.flash.bad", fallback: "That code is not correct, or it was already used.", bad: true },
  wait: { key: "admin.security.flash.wait", fallback: "Too many attempts. Wait 15 minutes.", bad: true },
};

type Props = { searchParams: Promise<{ required?: string; msg?: string }> };

export default async function SecurityPage({ searchParams }: Props) {
  const { required, msg } = await searchParams;
  const t = await getT();
  const x = (key: string, fallback: string, vars?: Record<string, string | number>) => tr(t, `admin.security.${key}`, fallback, vars);
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  const secret = readSecret();
  const [row] = await getDb().select().from(users).where(eq(users.id, user.id)).limit(1);
  const enabled = row?.totpEnabled === 1;
  const pendingSecret = !enabled && row?.totpSecret && secret ? decryptSecret(row.totpSecret, secret) : null;
  const requiredNow = (await getSettingValues())["admin.twoStep"] === "1";
  const left = (() => {
    try {
      const parsed: unknown = JSON.parse(row?.recoveryHashes ?? "[]");
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  })();
  const flash = msg ? MESSAGES[msg] : undefined;
  const formLabels = {
    codesSaved: x("codesSaved", "Save these recovery codes now. Each works once, and they are not shown again."),
    saved: x("saved", "I saved them, continue"),
    enrolCode: x("enrolCode", "6-digit code from the app"),
    turnOn: x("turnOn", "Turn on two-step"),
    regenCode: x("regenCode", "Current code (app or recovery code)"),
    regenerate: x("regenerate", "Make new recovery codes"),
  };
  return (
    <div className="panel maintenance stack">
      <h1>{x("title", "Two-step sign-in")}</h1>
      {required && !enabled ? <div className="notice bad" role="alert">{x("required", "Your team requires two-step sign-in. Set it up to continue.")}</div> : null}
      {flash ? <div className={`notice ${flash.bad ? "bad" : "good"}`} role="status">{x(flash.key.replace("admin.security.", ""), flash.fallback)}</div> : null}

      {enabled ? (
        <>
          <p>{x("statusPre", "Two-step is")} <span className="badge good">{x("on", "on")}</span> {x("statusPost", "for {email}. Recovery codes left:", { email: user.email })} <b>{left}</b></p>
          <section className="stack">
            <h2>{x("newCodes", "New recovery codes")}</h2>
            <RegenerateForm labels={formLabels} />
          </section>
          <section className="stack">
            <h2>{x("turnOffTitle", "Turn off")}</h2>
            {requiredNow ? <p className="muted">{x("turnOffNote", "Your team requires two-step, so you would be asked to set it up again.")}</p> : null}
            <form action={disableTwoStep} className="stack">
              <div className="field">
                <label htmlFor="off-code">{x("offCode", "Your password, or a current code (app or recovery code)")}</label>
                <input id="off-code" name="code" type="password" autoComplete="current-password" maxLength={200} className="input" required />
              </div>
              <button type="submit" className="btn">{x("turnOff", "Turn off two-step")}</button>
            </form>
          </section>
          <Link href="/admin" className="btn">{x("back", "Back to admin")}</Link>
        </>
      ) : pendingSecret ? (
        <>
          <ol className="stack">
            <li>{x("step1", "Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).")}</li>
            <li>{x("step2", "Add an account by choosing \"enter a setup key\". Name: Predictoq. Type: time-based.")}</li>
            <li>{x("step3", "Setup key (also on your phone via the link below):")}</li>
          </ol>
          <pre className="panel" style={{ margin: 0, fontFamily: "var(--font-mono, monospace)", wordBreak: "break-all", whiteSpace: "pre-wrap" }}>{pendingSecret.match(/.{1,4}/g)?.join(" ")}</pre>
          <a className="btn" href={otpauthUri(user.email, pendingSecret, "Predictoq")}>{x("openApp", "Open in my authenticator app")}</a>
          <ConfirmForm labels={formLabels} />
        </>
      ) : (
        <>
          <p>{x("intro", "Two-step adds a 6-digit code from your phone after your password. It protects the admin area if a password leaks.")}</p>
          <form action={startEnrol}><button type="submit" className="btn primary">{x("setUp", "Set up two-step")}</button></form>
          {required ? null : <Link href="/admin" className="btn">{x("back", "Back to admin")}</Link>}
        </>
      )}
      <form action={signOut}><button type="submit" className="btn">{x("signOut", "Sign out")}</button></form>
    </div>
  );
}
