import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { getCurrentUser } from "@/lib/auth/current";
import { getBrand } from "@/lib/brand";
import { getMarketRows } from "@/lib/marketData";
import { getSettingValues } from "@/lib/settings";
import { getLocale } from "@/lib/t";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [s, brand, locale] = await Promise.all([getSettingValues(), getBrand(), getLocale()]);
  const t = getTranslator(locale);
  if (s["site.maintenance"] === "1") {
    return (
      <div className="panel maintenance">
        <h1>{t("app.maintenance.title")}</h1>
        <p className="muted">{t("app.maintenance.text")}</p>
      </div>
    );
  }
  const ticker = s["site.ticker"] === "1" ? await getMarketRows() : [];
  const showAdmin = (await getCurrentUser()) !== null;
  return (
    <Shell ticker={ticker} brand={brand} t={t} locale={locale} showLang={s["lang.th"] === "1"} showLottery={s["modules.lottery"] === "1" || showAdmin} showAdmin={showAdmin}>
      {children}
    </Shell>
  );
}
