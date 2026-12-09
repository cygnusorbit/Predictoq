import Link from "next/link";
import { DrawBlock } from "@/components/DrawBlock";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { OfficialSource } from "@/components/OfficialSource";
import { ALL_GAMES, COUNTRY_OF, GAME_SLUG } from "@/lib/lottery/countries";
import { lotteryAccess } from "@/lib/lottery/access";
import { getDrawCount, getRecentDraws } from "@/lib/lottery/read";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

export default async function LotteryPage() {
  const [access, t] = await Promise.all([lotteryAccess(), getT()]);
  if (access === "off") return <LotteryOff t={t} />;
  const cards = await Promise.all(
    ALL_GAMES.map(async (code) => ({ code, latest: (await getRecentDraws(code, 1))[0], count: await getDrawCount(code) })),
  );
  return (
    <div className="stack">
      <h1>{t("app.lottery.title")}</h1>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <div className="grid two">
        {cards.map(({ code, latest, count }) => (
          <section className="panel stack" key={code}>
            <div>
              <div className="muted">{t(`app.lottery.countries.${COUNTRY_OF[code]}`)}</div>
              <h2>{t(`app.lottery.games.${code}`)}</h2>
            </div>
            {latest ? <DrawBlock draw={latest} t={t} /> : <div className="empty">{t("app.lottery.noDraws")}</div>}
            <OfficialSource code={code} t={t} compact />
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
        <section className="panel stack">
          <div>
            <div className="muted">{t("app.lottery.countries.my")}</div>
            <h2>{t("app.lottery.comingLater")}</h2>
          </div>
          <span className="badge">{t("app.lottery.comingLater")}</span>
        </section>
      </div>
      <p className="muted">{t("app.lottery.intro")}</p>
    </div>
  );
}
