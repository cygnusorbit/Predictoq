import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { getMarketRows } from "@/lib/marketData";
import { getSettingValues } from "@/lib/settings";
import { t } from "@/lib/t";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const s = await getSettingValues();
  if (s["site.maintenance"] === "1") {
    return (
      <div className="panel maintenance">
        <h1>{t("app.maintenance.title")}</h1>
        <p className="muted">{t("app.maintenance.text")}</p>
      </div>
    );
  }
  const ticker = s["site.ticker"] === "1" ? await getMarketRows() : [];
  return <Shell ticker={ticker}>{children}</Shell>;
}
