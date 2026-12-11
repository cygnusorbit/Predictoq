import Link from "next/link";
import { redirect } from "next/navigation";
import { Toggle } from "@/components/Toggle";
import { readPendingJoin } from "@/lib/auth/join";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { createAccountAction } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ error?: string }> };

/** First sign-in with a provider: confirm age and accept the terms before the account exists. */
export default async function WelcomePage({ searchParams }: Props) {
  const [pending, t, sp] = await Promise.all([readPendingJoin(), getT(), searchParams]);
  if (!pending) redirect("/login?error=join");
  const provider = pending.provider === "telegram" ? "Telegram" : "Google";
  return (
    <div className="stack" style={{ maxWidth: 480 }}>
      <h1>{tr(t, "app.join.title", "Create your account")}</h1>
      <p className="muted">{tr(t, "app.join.intro", "You signed in with {provider} as {name}. One last step before your account is made.", { provider, name: pending.name })}</p>
      {sp.error === "consent" ? <div className="notice bad" role="alert">{tr(t, "app.join.needBoth", "Switch on both to continue.")}</div> : null}
      <form action={createAccountAction} className="panel stack">
        <div className="pb-fieldrow">
          <span>{tr(t, "app.join.age", "I am 18 years old or older")}</span>
          <Toggle name="age" label={tr(t, "app.join.age", "I am 18 years old or older")} />
        </div>
        <div className="pb-fieldrow">
          <span>
            {tr(t, "app.join.termsPre", "I accept the")} <Link href="/terms">{tr(t, "app.join.terms", "Terms")}</Link> {tr(t, "app.join.and", "and the")} <Link href="/disclaimer">{tr(t, "app.join.disclaimer", "Disclaimer")}</Link>
          </span>
          <Toggle name="terms" label={tr(t, "app.join.termsLabel", "I accept the Terms and the Disclaimer")} />
        </div>
        <p className="muted pb-small">{tr(t, "app.join.note", "Predictoq is a forecasting and analytics tool, not gambling. We store your name and the account you signed in with, no password and no email.")}</p>
        <button type="submit" className="btn primary">{tr(t, "app.join.create", "Create my account")}</button>
      </form>
    </div>
  );
}
