import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { readSecret } from "@/lib/auth/session";
import { readPending } from "@/lib/auth/sessionCookie";
import { cancelVerify, verifyCode } from "./actions";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, [string, string]> = {
  bad: ["admin.verify.errBad", "That code is not correct, or it was already used. Try the next code from your app."],
  wait: ["admin.login.errWait", "Too many attempts. Wait 15 minutes and try again."],
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function VerifyPage({ searchParams }: Props) {
  const { error } = await searchParams;
  if (await getCurrentUser()) redirect("/admin");
  const secret = readSecret();
  if (!secret || (await readPending(secret)) === null) redirect("/admin/login?error=expired");
  const t = await getT();
  const e = error ? ERRORS[error] : undefined;
  const message = e ? tr(t, e[0], e[1]) : undefined;
  return (
    <div className="panel maintenance stack">
      <h1>{tr(t, "admin.verify.title", "Two-step check")}</h1>
      <p className="muted">{tr(t, "admin.verify.intro", "Open your authenticator app and type the 6-digit code for Predictoq. You can also use one recovery code.")}</p>
      {message ? <div className="notice bad" role="alert">{message}</div> : null}
      <form action={verifyCode} className="stack">
        <div className="field">
          <label htmlFor="code">{tr(t, "admin.verify.code", "Code")}</label>
          <input id="code" name="code" type="text" inputMode="text" autoComplete="one-time-code" autoFocus className="input" maxLength={40} required />
        </div>
        <button type="submit" className="btn primary">{tr(t, "admin.verify.submit", "Verify")}</button>
      </form>
      <form action={cancelVerify}><button type="submit" className="btn">{tr(t, "admin.verify.back", "Back to sign-in")}</button></form>
    </div>
  );
}
