import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { readSecret } from "@/lib/auth/session";
import { signIn } from "./actions";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, [string, string]> = {
  bad: ["admin.login.errBad", "Email or password is not correct."],
  wait: ["admin.login.errWait", "Too many attempts. Wait 15 minutes and try again."],
  config: ["admin.login.errConfig", "The server is missing SESSION_SECRET (32 or more characters)."],
  expired: ["admin.login.errExpired", "The two-step check timed out. Sign in again."],
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function AdminLoginPage({ searchParams }: Props) {
  const { error } = await searchParams;
  if (await getCurrentUser()) redirect("/admin");
  const t = await getT();
  const msgOf = (code: string | undefined): string | undefined => {
    const e = code ? ERRORS[code] : undefined;
    return e ? tr(t, e[0], e[1]) : undefined;
  };
  const message = msgOf(error);
  return (
    <div className="panel maintenance stack">
      <h1>{tr(t, "admin.login.title", "Team sign-in")}</h1>
      {readSecret() ? null : <div className="notice bad">{msgOf("config")}</div>}
      {message ? <div className="notice bad" role="alert">{message}</div> : null}
      <form action={signIn} className="stack">
        <div className="field">
          <label htmlFor="email">{tr(t, "admin.login.email", "Email")}</label>
          <input id="email" name="email" type="email" autoComplete="username" className="input" required />
        </div>
        <div className="field">
          <label htmlFor="password">{tr(t, "admin.login.password", "Password")}</label>
          <input id="password" name="password" type="password" autoComplete="current-password" className="input" required />
        </div>
        <button type="submit" className="btn primary">{tr(t, "admin.login.submit", "Sign in")}</button>
      </form>
      <p className="muted">{tr(t, "admin.login.note", "Customers do not use this page.")}</p>
    </div>
  );
}
