import Link from "next/link";
import { notFound } from "next/navigation";
import { DrawBlock } from "@/components/DrawBlock";
import { LotteryBalls } from "@/components/LotteryBalls";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { OfficialSource } from "@/components/OfficialSource";
import { CHANCE_ONE_IN, GAME_SLUG, findCountry } from "@/lib/lottery/countries";
import { lotteryAccess } from "@/lib/lottery/access";
import { getPickRecord, getPicksForDates, getRecentDraws, getTotoFrequency } from "@/lib/lottery/read";
import {
  MIN_SCORED_LISTS,
  TOTO_EXPECTED_MATCHES,
  extremes,
  formatRating,
  frequencyCells,
  matchedCount,
  meterPercent,
} from "@/lib/lottery/view";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ country: string }>; searchParams: Promise<{ game?: string }> };

const RECENT = 5;

export default async function CountryPage({ params, searchParams }: Props) {
  const [{ country }, { game }] = await Promise.all([params, searchParams]);
  const c = findCountry(country);
  if (!c) notFound();
  const [access, t] = await Promise.all([lotteryAccess(), getT()]);
  if (access === "off") return <LotteryOff t={t} />;

  const code = c.games.find((g) => GAME_SLUG[g] === game) ?? c.games[0]!;
  const [draws, record] = await Promise.all([getRecentDraws(code, RECENT), getPickRecord(code)]);
  const picks = code === "sg_toto" ? await getPicksForDates(code, draws.map((d) => d.drawDate)) : new Map();
  const freq = code === "sg_toto" ? await getTotoFrequency() : null;
  const cells = freq ? frequencyCells(freq.counts, freq.draws) : null;
  const ext = cells ? extremes(cells.cells) : null;
  const within = cells ? cells.cells.filter((x) => x.mark === "near").length : 0;
  const ratingOk = code === "sg_toto" && record.avgMatched !== null && record.scored >= MIN_SCORED_LISTS;

  return (
    <div className="stack">
      <p>
        <Link href="/lottery">{t("app.lottery.back")}</Link>
      </p>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t(`app.lottery.countries.${c.slug}`)}</h1>
        <nav className="row" aria-label="Games">
          {c.games.length > 1
            ? c.games.map((g) => (
                <Link key={g} className={g === code ? "btn primary" : "btn"} href={`/lottery/${c.slug}?game=${GAME_SLUG[g]}`} aria-current={g === code ? "page" : undefined}>
                  {t(`app.lottery.shortGames.${g}`)}
                </Link>
              ))
            : null}
          <Link className="btn" href={`/lottery/picks?game=${GAME_SLUG[code]}`}>{t("app.lottery.nextPicks")}</Link>
        </nav>
      </div>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <OfficialSource code={code} t={t} />

      <div className="grid three">
        <div className="panel stack">
          <span className="muted">{t("app.lottery.ratingTitle")}</span>
          {ratingOk && record.avgMatched !== null ? (
            <>
              <div className="tilevalue">{t("app.lottery.ratingValue", { rating: formatRating(record.avgMatched) })}</div>
              <div className="meter" role="img" aria-label={t("app.lottery.ratingValue", { rating: formatRating(record.avgMatched) })}>
                <div className="meterfill" style={{ width: `${meterPercent(record.avgMatched)}%` }} />
                <div className="metermark" style={{ left: "20%" }} />
              </div>
              <div className="muted">{t("app.lottery.ratingNote")}</div>
            </>
          ) : (
            <>
              <div className="tilevalue">{code === "sg_toto" ? "-" : t("app.lottery.tileNA")}</div>
              <div className="muted">
                {code === "sg_toto" && record.scored > 0
                  ? t("app.lottery.ratingBuild", { scored: record.scored, min: MIN_SCORED_LISTS })
                  : t("app.lottery.ratingNone")}
              </div>
            </>
          )}
        </div>
        <div className="panel stack">
          <span className="muted">{t("app.lottery.listsChecked")}</span>
          <div className="tilevalue">{record.scored}</div>
          <div className="muted">{t("app.lottery.listsCheckedNote")}</div>
        </div>
        <div className="panel stack">
          <span className="muted">{t("app.lottery.avgTitle")}</span>
          <div className="tilevalue">{record.avgMatched !== null ? record.avgMatched.toFixed(2) : "-"}</div>
          <div className="muted">{t("app.lottery.avgNote", { chance: TOTO_EXPECTED_MATCHES.toFixed(2) })}</div>
        </div>
      </div>

      <div className="split">
        <section className="panel stack">
          <h2>{t("app.lottery.recent")}</h2>
          {draws.length === 0 ? <div className="empty">{t("app.lottery.noDraws")}</div> : null}
          {draws.map((d) => {
            const winning = d.tiers.find((x) => x.tier === "main")?.values ?? [];
            const mine = picks.get(d.drawDate) ?? [];
            return (
              <DrawBlock key={d.drawKey} draw={d} t={t}>
                {mine.map((p: { id: number; numbers: string[] }) => (
                  <div className="tierrow" key={p.id}>
                    <span className="tierlabel muted">{t("app.lottery.ourList")}</span>
                    <LotteryBalls values={p.numbers} marked={winning} />
                    <strong>{t("app.lottery.matched", { count: matchedCount(p.numbers, winning) })}</strong>
                  </div>
                ))}
              </DrawBlock>
            );
          })}
          {draws.length > 0 ? <p className="muted">{t("app.lottery.tickNote")}</p> : null}
        </section>

        <aside className="stack">
          <section className="panel stack">
            <h3>{t("app.lottery.tipsTitle")}</h3>
            {ext && cells ? (
              <>
                <p>{t("app.lottery.tipMost", { n: ext.most.n, count: ext.most.count, expected: cells.expected.toFixed(1) })}</p>
                <p>{t("app.lottery.tipLeast", { n: ext.least.n, count: ext.least.count })}</p>
                <p>{t("app.lottery.tipSpread", { within })}</p>
              </>
            ) : null}
            <p>{t("app.lottery.tipBudget")}</p>
          </section>
          <section className="notice">
            <strong>{t("app.lottery.nextTitle")}</strong>
            <p>{t("app.lottery.nextText")}</p>
            <p className="muted">{t(`app.lottery.chance.${code}`, { n: CHANCE_ONE_IN[code].toLocaleString("en-US") })}</p>
            <Link className="btn primary" href={`/lottery/picks?game=${GAME_SLUG[code]}`}>{t("app.lottery.viewPicks")}</Link>
          </section>
          <section className="panel stack">
            <h3>{t("app.lottery.howTitle")}</h3>
            <p className="muted">{t("app.lottery.howText")}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
