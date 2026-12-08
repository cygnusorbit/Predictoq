import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current";
import { readSecret } from "@/lib/auth/session";
import { readPending } from "@/lib/auth/sessionCookie";
import { cancelVerify, verifyCode } from "./actions";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  bad: "That code is not correct, or it was already used. Try the next code from your app.",
  wait: "Too many attempts. Wait 15 minutes and try again.",
};

type Props = { searchParams: Promise<{ error?: string }> };

export default async function VerifyPage({ searchParams }: Props) {
  const { error } = await searchParams;
  if (await getCurrentUser()) redirect("/admin");
  const secret = readSecret();
  if (!secret || (await readPending(secret)) === null) redirect("/admin/login?error=expired");
  const message = error ? ERRORS[error] : undefined;
  return (
    <div className="panel maintenance stack">
      <h1>Two-step check</h1>
      <p className="muted">Open your authenticator app and type the 6-digit code for Predictoq. You can also use one recovery code.</p>
      {message ? <div className="notice bad" role="alert">{message}</div> : null}
      <form action={verifyCode} className="stack">
        <div className="field">
          <label htmlFor="code">Code</label>
          <input id="code" name="code" type="text" inputMode="text" autoComplete="one-time-code" autoFocus className="input" maxLength={40} required />
        </div>
        <button type="submit" className="btn primary">Verify</button>
      </form>
      <form action={cancelVerify}><button type="submit" className="btn">Back to sign-in</button></form>
    </div>
  );
}
