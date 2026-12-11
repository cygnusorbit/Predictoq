import Link from "next/link";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

const PROVIDERS = [
  { key: "login.telegram", name: "Telegram" },
  { key: "login.line", name: "LINE" },
  { key: "login.google", name: "Google" },
  { key: "login.facebook", name: "Facebook" },
  { key: "login.apple", name: "Apple" },
];

export default async function LoginPage() {
  const [s, t] = await Promise.all([getSettingValues(), getT()]);
  return (
    <div className="stack" style={{ maxWidth: 480 }}>
      <div>
        <h1>{t("app.login.title")}</h1>
        <p className="muted">{t("app.login.intro")}</p>
      </div>
      <section className="panel stack">
        {PROVIDERS.map((p) => (
          <div key={p.key} className="row">
            <button type="button" className="btn grow" disabled aria-disabled="true">
              {t("app.login.continueWith", { name: p.name })}
            </button>
            <span className="badge">{s[p.key] === "1" ? t("app.login.onNeedsSetup") : t("app.login.notConnected")}</span>
          </div>
        ))}
      </section>
      <p className="muted navline">
        <Link href="/admin/login">{t("app.login.team")}</Link>
      </p>
    </div>
  );
}
