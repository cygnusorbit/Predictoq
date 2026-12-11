import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth/member";
import { devSignInAllowed, safeNext } from "@/lib/auth/memberRules";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { devSignIn } from "./actions";
import { TelegramButton } from "@/components/TelegramButton";
import { providerReady } from "@/lib/auth/providers";
import { tr } from "@/lib/adminT";

export const dynamic = "force-dynamic";

/** Sign-in problems, by the error code in the address (English here; texts in messages/*.json). */
const LOGIN_ERRORS: Record<string, string> = {
  provider: "This sign-in method is not available right now.",
  telegram: "Telegram sign-in could not be checked. Please try again.",
  google: "Google sign-in did not finish. Please try again.",
  suspended: "This account is suspended. Contact us if you think this is a mistake.",
  team: "This account belongs to the team. Use Team sign-in.",
  wait: "Too many tries. Please wait a few minutes.",
  config: "Sign-in is not set up on this server yet.",
  join: "The sign-in step timed out. Please sign in again.",
  exists: "This account already exists. Please sign in again.",
};

const PROVIDERS = [
  { key: "login.telegram", name: "Telegram" },
  { key: "login.line", name: "LINE" },
  { key: "login.google", name: "Google" },
  { key: "login.facebook", name: "Facebook" },
  { key: "login.apple", name: "Apple" },
];

type Props = { searchParams: Promise<{ next?: string; error?: string; notice?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const [s, t, sp, member, h] = await Promise.all([getSettingValues(), getT(), searchParams, getCurrentMember(), headers()]);
  const next = safeNext(sp.next);
  // Already signed in: go straight on.
  if (member) redirect(next);
  const dev = devSignInAllowed(process.env.NODE_ENV, h.get("host"));
  // Telegram needs a full address to send the browser back to; SITE_URL is the public address of the site.
  const siteUrl = (process.env.SITE_URL ?? `https://${h.get("host") ?? ""}`).replace(/\/+$/, "");
  return (
    <div className="stack" style={{ maxWidth: 480 }}>
      <div>
        <h1>{t("app.login.title")}</h1>
        <p className="muted">{t("app.login.intro")}</p>
      </div>
      {sp.notice === "signedOutAll" ? <div className="notice good" role="status">{t("app.login.signedOutAll")}</div> : null}
      {sp.error && LOGIN_ERRORS[sp.error] ? <div className="notice bad" role="alert">{tr(t, `app.login.err.${sp.error}`, LOGIN_ERRORS[sp.error] ?? "")}</div> : null}
      <section className="panel stack">
        {PROVIDERS.map((p) => {
          const label = t("app.login.continueWith", { name: p.name });
          const nextQ = `next=${encodeURIComponent(next)}`;
          if (p.key === "login.telegram" && providerReady("telegram", s, process.env)) {
            return <TelegramButton key={p.key} bot={process.env.TELEGRAM_BOT_USERNAME ?? ""} authUrl={`${siteUrl}/auth/telegram?${nextQ}`} label={label} />;
          }
          if (p.key === "login.google" && providerReady("google", s, process.env)) {
            return <a key={p.key} className="btn grow" href={`/auth/google?${nextQ}`}>{label}</a>;
          }
          return (
            <div key={p.key} className="row">
              <button type="button" className="btn grow" disabled aria-disabled="true">{label}</button>
              <span className="badge">{s[p.key] === "1" ? t("app.login.onNeedsSetup") : t("app.login.notConnected")}</span>
            </div>
          );
        })}
      </section>
      {dev ? (
        <section className="panel stack">
          <h2>{t("app.login.devTitle")}</h2>
          <p className="muted">{t("app.login.devHelp")}</p>
          {sp.error === "devName" ? <div className="notice bad" role="alert">{t("app.login.devNameError")}</div> : null}
          {sp.error === "devBlocked" ? <div className="notice bad" role="alert">{t("app.login.devBlocked")}</div> : null}
          <form action={devSignIn} className="stack">
            <input type="hidden" name="next" value={next} />
            <div className="field">
              <label htmlFor="dev-handle">{t("app.login.devName")}</label>
              <input id="dev-handle" name="handle" className="input" required minLength={2} maxLength={40} autoComplete="off" />
            </div>
            <button type="submit" className="btn primary">{t("app.login.devSubmit")}</button>
          </form>
        </section>
      ) : null}
      <p className="muted navline">
        <Link href="/admin/login">{t("app.login.team")}</Link>
      </p>
    </div>
  );
}
