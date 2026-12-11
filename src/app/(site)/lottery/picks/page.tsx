import Link from "next/link";
import { notFound } from "next/navigation";
import { LotteryBalls } from "@/components/LotteryBalls";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { OfficialSource } from "@/components/OfficialSource";
import { CHANCE_ONE_IN, GAME_SLUG, PICK_GAMES, gameFromParam, hasPicks } from "@/lib/lottery/countries";
import { gameAccessAll, lotteryAccess } from "@/lib/lottery/access";
import { getRecordByMethod, getUpcomingPicks } from "@/lib/lottery/read";
import { TOTO_EXPECTED_MATCHES } from "@/lib/lottery/view";
import { getT } from "@/lib/t";
import { SignInToUse } from "@/components/SignInToUse";
import { lockedForViewer } from "@/lib/auth/membersOnly";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ game?: string }> };

export default async function PicksPage({ searchParams }: Props) {
  const { game } = await searchParams;
  const [access, t] = await Promise.all([lotteryAccess(), getT()]);
  if (access === "off") return <LotteryOff t={t} />;
  const asked = gameFromParam(game);
  const gameSwitch = await gameAccessAll();
  const pickGames = PICK_GAMES.filter((g) => gameSwitch[g] !== "off");
  if (pickGames.length === 0) notFound();
  const code = asked !== undefined && hasPicks(asked) && pickGames.includes(asked) ? asked : pickGames[0]!;
  if (await lockedForViewer("members.picks")) {
    return (
      <div className="stack">
        <p className="muted navline"><Link href="/lottery">{t("app.lottery.title")}</Link> / {t("app.lottery.tabPicks")}</p>
        <h1>{t("app.lottery.picksTitle")}</h1>
        <SignInToUse t={t} next={`/lottery/picks?game=${GAME_SLUG[code]}`} />
      </div>
    );
  }
  const today = new Date().toISOString().slice(0, 10);
  const [picks, record] = await Promise.all([getUpcomingPicks(code, today), getRecordByMethod(code)]);
  const byDate = new Map<string, typeof picks>();
  for (const p of picks) byDate.set(p.targetDate, [...(byDate.get(p.targetDate) ?? []), p]);

  return (
    <div className="stack">
      <p className="muted navline"><Link href="/lottery">{t("app.lottery.title")}</Link> / {t("app.lottery.tabPicks")}</p>
      <h1>{t("app.lottery.picksTitle")}</h1>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <p className="muted">{t("app.lottery.picksIntro")}</p>
      <p className="muted">{t("app.lottery.picksNotOfficial")}</p>
      <nav className="tabs" aria-label="Games">
        {pickGames.map((g) => (
          <Link key={g} href={`/lottery/picks?game=${GAME_SLUG[g]}`} aria-current={g === code ? "page" : undefined}>{t(`app.lottery.shortGames.${g}`)}</Link>
        ))}
      </nav>

      <div className="split">
        <section className="panel stack">
          <h2>{t("app.lottery.upcoming")}</h2>
          {picks.length === 0 ? <div className="empty">{t("app.lottery.noPicks")}</div> : null}
          {[...byDate.entries()].map(([date, sets]) => (
            <div className="drawrow" key={date}>
              <div className="drawhead"><strong>{date}</strong></div>
              {sets.map((p, i) => (
                <div className="stack" key={p.id}>
                  <div className="tierrow">
                    <span className="tierlabel muted">{t("app.lottery.setNo", { n: i + 1 })}</span>
                    <LotteryBalls values={p.numbers} />
                    <span className="badge">{t(`app.lottery.method.${p.method}`)}</span>
                  </div>
                  <div className="muted">{p.reason}</div>
                  <div className="muted">{t("app.lottery.lockedAt", { when: p.lockedAt })}</div>
                </div>
              ))}
            </div>
          ))}
        </section>

        <aside className="stack">
          <section className="notice">
            <strong>{t("app.lottery.chanceTitle")}</strong>
            {CHANCE_ONE_IN[code] === undefined ? null : <p>{t(`app.lottery.chance.${code}`, { n: CHANCE_ONE_IN[code].toLocaleString("en-US") })}</p>}
            <p className="muted">{t("app.lottery.chanceNote")}</p>
          </section>
          <section className="panel stack">
            <h3>{t("app.lottery.recordTitle")}</h3>
            {record.length === 0 ? (
              <p className="muted">{t("app.lottery.recordNone")}</p>
            ) : (
              <div className="tablewrap">
                <table className="table">
                  <thead>
                    <tr><th>{t("app.lottery.colMethod")}</th><th className="num">{t("app.lottery.colLists")}</th><th className="num">{t("app.lottery.colAvg")}</th>{code === "sg_toto" ? <th className="num">{t("app.lottery.colChance")}</th> : null}</tr>
                  </thead>
                  <tbody>
                    {record.map((r) => (
                      <tr key={r.method}>
                        <td>{t(`app.lottery.method.${r.method}`)}</td>
                        <td className="num">{r.scored}</td>
                        <td className="num">{r.avgMatched.toFixed(2)}</td>
                        {code === "sg_toto" ? <td className="num">{TOTO_EXPECTED_MATCHES.toFixed(2)}</td> : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted">{t("app.lottery.recordNote")}</p>
          </section>
          <section className="panel">
            <strong>{t("app.lottery.alwaysTitle")}</strong>
            <p className="muted">{t("app.lottery.alwaysText")}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
