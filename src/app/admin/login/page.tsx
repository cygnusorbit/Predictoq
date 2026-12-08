import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { readSecret } from "@/lib/auth/session";
import { signIn } from "./actions";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  bad: "Email or password is not correct.",
  wait: "Too many attempts. Wait 15 minutes and try again.",
  config: "The server is missing SESSION_SECRET (32 or more characters).",
  expired: "The two-step check timed out. Sign in again.",
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function AdminLoginPage({ searchParams }: Props) {
  const { error } = await searchParams;
  if (await getCurrentUser()) redirect("/admin");
  const message = error ? ERRORS[error] : undefined;
  return (
    <div className="panel maintenance stack">
      <h1>Team sign-in</h1>
      {readSecret() ? null : <div className="notice bad">{ERRORS.config}</div>}
      {message ? <div className="notice bad" role="alert">{message}</div> : null}
      <form action={signIn} className="stack">
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" className="input" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" className="input" required />
        </div>
        <button type="submit" className="btn primary">Sign in</button>
      </form>
      <p className="muted">Customers do not use this page.</p>
    </div>
  );
}
