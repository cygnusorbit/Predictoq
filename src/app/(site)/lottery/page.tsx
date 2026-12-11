import Link from "next/link";
import { DrawBlock } from "@/components/DrawBlock";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { OfficialSource } from "@/components/OfficialSource";
import { ALL_GAMES, COUNTRIES, COUNTRY_OF, GAME_SLUG, findCountry } from "@/lib/lottery/countries";
import { gameAccessAll, lotteryAccess } from "@/lib/lottery/access";
import { getArchiveCount, getDrawCount, getRecentDraws } from "@/lib/lottery/read";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ country?: string }> };

export default async function LotteryPage({ searchParams }: Props) {
  const { country } = await searchParams;
  const [access, t] = await Promise.all([lotteryAccess(), getT()]);
  if (access === "off") return <LotteryOff t={t} />;
  const active = country === undefined ? undefined : findCountry(country);
  const gameSwitch = await gameAccessAll();
  const games = (active ? active.games : ALL_GAMES).filter((g) => gameSwitch[g] !== "off");
  const cards = await Promise.all(
    games.map(async (code) => ({ code, latest: (await getRecentDraws(code, 1))[0], count: await getDrawCount(code), archive: await getArchiveCount(code) })),
  );
  return (
    <div className="stack">
      <h1>{t("app.lottery.title")}</h1>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <nav className="tabs" aria-label={t("app.lottery.countryFilter")}>
        <Link href="/lottery" aria-current={active ? undefined : "page"}>{t("app.lottery.tabAll")}</Link>
        {COUNTRIES.map((c) => (
          <Link key={c.slug} href={`/lottery?country=${c.slug}`} aria-current={active?.slug === c.slug ? "page" : undefined}>
            {t(`app.lottery.countries.${c.slug}`)}
          </Link>
        ))}
      </nav>
      <div className="grid two">
        {cards.map(({ code, latest, count, archive }) => (
          <section className="panel stack" key={code}>
            <div>
              <div className="muted">{t(`app.lottery.countries.${COUNTRY_OF[code]}`)}</div>
              <h2>{t(`app.lottery.games.${code}`)}</h2>
              {gameSwitch[code] === "preview" ? <span className="badge warn">{t("app.lottery.hiddenBadge")}</span> : null}
              {code === "my_magnum_powerball" ? <span className="badge">{t("app.lottery.endedBadge")}</span> : null}
            </div>
            {latest ? <DrawBlock draw={latest} t={t} /> : <div className="empty">{t("app.lottery.noDraws")}</div>}
            <OfficialSource code={code} t={t} compact archive={archive} />
            <div className="muted">{t("app.lottery.onRecord", { count })}</div>
            <div className="row">
              <Link className="btn primary" href={`/lottery/${COUNTRY_OF[code]}?game=${GAME_SLUG[code]}`}>
                {t("app.lottery.openDashboard")}
              </Link>
              <Link className="btn" href={`/lottery/game/${code}`}>
                {t("app.lottery.gamePage")}
              </Link>
            </div>
          </section>
        ))}
      </div>
      <p className="muted">{t("app.lottery.intro")}</p>
    </div>
  );
}
