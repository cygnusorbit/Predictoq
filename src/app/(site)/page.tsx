import { cookies } from "next/headers";
import Link from "next/link";
import { MarketTable } from "@/components/MarketTable";
import { getMarketRows } from "@/lib/marketData";
import { getSettingValues } from "@/lib/settings";
import { CountryMenu } from "@/components/CountryMenu";
import { LotteryGameCard } from "@/components/LotteryGameCard";
import { LotteryPreview } from "@/components/LotteryNotices";
import { COUNTRIES } from "@/lib/lottery/countries";
import { gameAccessAll, lotteryAccess } from "@/lib/lottery/access";
import { getGameCards } from "@/lib/lottery/cards";
import { HOME_COUNTRY_COOKIE, pickHomeCountry } from "@/lib/lottery/homeCountry";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

const SNAPSHOT = ["WTI_SPOT", "HENRY_HUB_SPOT", "ILLINOIS_CORN_CASH_CHICAGO", "CRUDE_STOCKS_US", "NATGAS_STORAGE_L48"];

type Props = { searchParams: Promise<{ country?: string }> };

/** The latest draw of each shown game of the chosen country, or nothing when the Lottery module is off or every game is switched off. */
async function loadHomeLottery(requested: string | undefined) {
  const [access, gameSwitch, s, jar] = await Promise.all([lotteryAccess(), gameAccessAll(), getSettingValues(), cookies()]);
  if (access === "off") return null;
  const shown = COUNTRIES.filter((c) => c.games.some((g) => gameSwitch[g] !== "off"));
  const slug = pickHomeCountry([requested, jar.get(HOME_COUNTRY_COOKIE)?.value], shown.map((c) => c.slug), s["lottery.homeCountry"]);
  const active = shown.find((c) => c.slug === slug);
  if (!active) return null;
  const cards = await getGameCards(active.games.filter((g) => gameSwitch[g] !== "off"));
  return { access, gameSwitch, shown, active, cards };
}

export default async function HomePage({ searchParams }: Props) {
  const { country } = await searchParams;
  const [rows, s, t, lottery] = await Promise.all([getMarketRows(), getSettingValues(), getT(), loadHomeLottery(country)]);
  const snapshot = SNAPSHOT.map((c) => rows.find((r) => r.code === c)).filter((r) => r !== undefined);
  return (
    <div className="stack">
      <div>
        <h1>{t("app.home.headline")}</h1>
        <p className="muted">{t("app.home.intro")}</p>
      </div>
      {lottery ? (
        <section className="stack" aria-labelledby="home-lottery">
          <div className="row">
            <h2 className="grow" id="home-lottery">{t("app.home.latestTitle")}</h2>
            <CountryMenu
              label={t("app.home.countryLabel")}
              value={lottery.active.slug}
              options={lottery.shown.map((c) => ({ slug: c.slug, label: t(`app.lottery.countries.${c.slug}`), href: `/?country=${c.slug}` }))}
            />
          </div>
          {lottery.access === "preview" ? <LotteryPreview t={t} /> : null}
          <div className="grid two">
            {lottery.cards.map((card) => (
              <LotteryGameCard key={card.code} card={card} access={lottery.gameSwitch[card.code]} t={t} />
            ))}
          </div>
          <p className="disclaimer">{t("app.lottery.fun")}</p>
        </section>
      ) : null}
      <section className="panel">
        <div className="row">
          <h2 className="grow">{t("app.home.snapshot")}</h2>
          {s["modules.markets"] === "1" ? <Link href="/markets" className="btn">{t("app.home.viewAll")}</Link> : null}
        </div>
        <MarketTable rows={snapshot} sparklines={s["site.sparklines"] === "1"} t={t} />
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
    </div>
  );
}
