import Link from "next/link";
import { DrawBlock } from "@/components/DrawBlock";
import { OfficialSource } from "@/components/OfficialSource";
import { COUNTRY_OF, GAME_SLUG, isEndedGame, type GameAccess } from "@/lib/lottery/countries";
import type { GameCard } from "@/lib/lottery/cards";
import type { T } from "@/lib/t";

/** One game: country, name, latest draw, official source, draw count and the two links. Used on the home page and the Lottery page. */
export function LotteryGameCard({ card, access, t }: { card: GameCard; access: GameAccess; t: T }) {
  const { code, latest, count, archive, staleDays } = card;
  return (
    <section className="panel stack">
      <div>
        <div className="muted">{t(`app.lottery.countries.${COUNTRY_OF[code]}`)}</div>
        <h2>{t(`app.lottery.games.${code}`)}</h2>
        {access === "preview" ? <span className="badge warn">{t("app.lottery.hiddenBadge")}</span> : null}
        {isEndedGame(code) ? <span className="badge">{t("app.lottery.endedBadge")}</span> : null}
      </div>
      {latest ? <DrawBlock draw={latest} t={t} /> : <div className="empty">{t("app.lottery.noDraws")}</div>}
      {staleDays !== null ? <div className="notice" role="status">{t("app.lottery.staleNote", { days: staleDays })}</div> : null}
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
  );
}
