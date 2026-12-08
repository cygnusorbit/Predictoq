import Link from "next/link";
import { MarketTable } from "@/components/MarketTable";
import { getMarketRows } from "@/lib/marketData";
import { getSettingValues } from "@/lib/settings";
import { t } from "@/lib/t";

export const dynamic = "force-dynamic";

const SNAPSHOT = ["WTI_SPOT", "HENRY_HUB_SPOT", "ILLINOIS_CORN_CASH_CHICAGO", "CRUDE_STOCKS_US", "NATGAS_STORAGE_L48"];

export default async function HomePage() {
  const [rows, s] = await Promise.all([getMarketRows(), getSettingValues()]);
  const snapshot = SNAPSHOT.map((c) => rows.find((r) => r.code === c)).filter((r) => r !== undefined);
  return (
    <div className="stack">
      <div>
        <h1>{t("app.home.headline")}</h1>
        <p className="muted">{t("app.home.intro")}</p>
      </div>
      <section className="panel">
        <div className="row">
          <h2 className="grow">{t("app.home.snapshot")}</h2>
          {s["modules.markets"] === "1" ? <Link href="/markets" className="btn">{t("app.home.viewAll")}</Link> : null}
        </div>
        <MarketTable rows={snapshot} sparklines={s["site.sparklines"] === "1"} />
      </section>
      <div className="grid two">
        <section className="panel">
          <h3>{t("app.home.how")}</h3>
          <div className="stack">
            <p>{t("app.home.step1")}</p>
            <p>{t("app.home.step2")}</p>
            <p>{t("app.home.step3")}</p>
          </div>
        </section>
        <section className="panel">
          <h3>{t("app.home.researchTitle")}</h3>
          <p>{t("app.home.research")}</p>
        </section>
      </div>
      <p className="disclaimer">{t("app.disclaimer")}</p>
    </div>
  );
}
