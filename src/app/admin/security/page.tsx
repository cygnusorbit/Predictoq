import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/current";
import { readSecret } from "@/lib/auth/session";
import { decryptSecret, otpauthUri } from "@/lib/auth/totp";
import { getSettingValues } from "@/lib/settings";
import { signOut } from "../login/actions";
import { disableTwoStep, startEnrol } from "./actions";
import { ConfirmForm, RegenerateForm } from "./TwoStepForms";

export const dynamic = "force-dynamic";

const MESSAGES: Record<string, { text: string; bad: boolean }> = {
  off: { text: "Two-step is off for your account.", bad: false },
  bad: { text: "That code is not correct, or it was already used.", bad: true },
  wait: { text: "Too many attempts. Wait 15 minutes.", bad: true },
};

type Props = { searchParams: Promise<{ required?: string; msg?: string }> };

export default async function SecurityPage({ searchParams }: Props) {
  const { required, msg } = await searchParams;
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
  return (
    <div className="panel maintenance stack">
      <h1>Two-step sign-in</h1>
      {required && !enabled ? <div className="notice bad" role="alert">Your team requires two-step sign-in. Set it up to continue.</div> : null}
      {flash ? <div className={`notice ${flash.bad ? "bad" : "good"}`} role="status">{flash.text}</div> : null}

      {enabled ? (
        <>
          <p>Two-step is <span className="badge good">on</span> for {user.email}. Recovery codes left: <b>{left}</b>.</p>
          <section className="stack">
            <h2>New recovery codes</h2>
            <RegenerateForm />
          </section>
          <section className="stack">
            <h2>Turn off</h2>
            {requiredNow ? <p className="muted">Your team requires two-step, so you would be asked to set it up again.</p> : null}
            <form action={disableTwoStep} className="stack">
              <div className="field">
                <label htmlFor="off-code">Your password, or a current code (app or recovery code)</label>
                <input id="off-code" name="code" type="password" autoComplete="current-password" maxLength={200} className="input" required />
              </div>
              <button type="submit" className="btn">Turn off two-step</button>
            </form>
          </section>
          <Link href="/admin" className="btn">Back to admin</Link>
        </>
      ) : pendingSecret ? (
        <>
          <ol className="stack">
            <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).</li>
            <li>Add an account by choosing &quot;enter a setup key&quot;. Name: Predictoq. Type: time-based.</li>
            <li>Setup key (also on your phone via the link below):</li>
          </ol>
          <pre className="panel" style={{ margin: 0, fontFamily: "var(--font-mono, monospace)", wordBreak: "break-all", whiteSpace: "pre-wrap" }}>{pendingSecret.match(/.{1,4}/g)?.join(" ")}</pre>
          <a className="btn" href={otpauthUri(user.email, pendingSecret, "Predictoq")}>Open in my authenticator app</a>
          <ConfirmForm />
        </>
      ) : (
        <>
          <p>Two-step adds a 6-digit code from your phone after your password. It protects the admin area if a password leaks.</p>
          <form action={startEnrol}><button type="submit" className="btn primary">Set up two-step</button></form>
          {required ? null : <Link href="/admin" className="btn">Back to admin</Link>}
        </>
      )}
      <form action={signOut}><button type="submit" className="btn">Sign out</button></form>
    </div>
  );
}
