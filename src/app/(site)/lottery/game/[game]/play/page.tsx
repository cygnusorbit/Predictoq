import Link from "next/link";
import { notFound } from "next/navigation";
import { FourDGames } from "@/components/FourDGames";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { MembersGate } from "@/components/SignInToUse";
import { lockedForViewer } from "@/lib/auth/membersOnly";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { CHANCE_ONE_IN, COUNTRY_OF, GAME_SLUG, fourDGroup, gameFromParam, hasGames, hasPicks } from "@/lib/lottery/countries";
import { getDrawCount, getDrawRange } from "@/lib/lottery/read";
import { getSettingValues } from "@/lib/settings";
import { getLocale, getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ game: string }> };

/** Games page of a 4D game: Replay my list, Spot the real draw, Birthday finder. Members only by default (Settings > Members only). */
export default async function GamesPage({ params }: Props) {
  const { game } = await params;
  const code = gameFromParam(game);
  if (!code || !hasGames(code)) notFound();
  const [access, t, locale] = await Promise.all([lotteryAccess(), getT(), getLocale()]);
  if (access === "off") return <LotteryOff t={t} />;
  const gameSwitch = await gameAccess(code);
  if (gameSwitch === "off") notFound();

  const [range, total, settingValues, locked] = await Promise.all([getDrawRange(code), getDrawCount(code), getSettingValues(), lockedForViewer("members.games")]);
  const country = COUNTRY_OF[code];
  const here = `/lottery/game/${code}/play`;
  const group = fourDGroup(code);
  const name = t(`app.lottery.games.${code}`);
  const monthName = new Intl.DateTimeFormat(locale === "th" ? "th-TH-u-ca-gregory" : "en-GB", { month: "long", timeZone: "UTC" });
  const chanceOne = CHANCE_ONE_IN[code];

  return (
    <div className="stack">
      <p className="muted navline">
        <Link href="/lottery">{t("app.lottery.title")}</Link> / <Link href={`/lottery/${country}?game=${GAME_SLUG[code]}`}>{t(`app.lottery.countries.${country}`)}</Link> / <Link href={`/lottery/game/${code}`}>{t(`app.lottery.shortGames.${code}`)}</Link> / {t("app.lottery.tabGames")}
      </p>
      <div className="titlerow">
        <h1>{t("app.lottery.play.title", { game: name })}</h1>
        {total > 0 ? <span className="badge good">{t("app.lottery.drawsBadge", { count: total.toLocaleString("en-US") })}</span> : null}
      </div>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      {gameSwitch === "preview" ? <div className="notice" role="status">{t("app.lottery.hiddenNotice")}</div> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <nav className="tabs" aria-label="Sections">
        <Link href={`/lottery/game/${code}`}>{t("app.lottery.tabResults")}</Link>
        {hasPicks(code) ? <Link href={`/lottery/picks?game=${GAME_SLUG[code]}`}>{t("app.lottery.tabPicks")}</Link> : null}
        <Link href={here} aria-current="page">{t("app.lottery.tabGames")}</Link>
      </nav>
      <p className="muted">{t("app.lottery.play.intro")}</p>
      {chanceOne !== undefined ? (
        <section className="notice">
          <strong>{t("app.lottery.chanceTitle")}</strong>
          <div>{t(`app.lottery.chance.${code}`, { n: chanceOne.toLocaleString("en-US") })}</div>
          <div className="muted">{t("app.lottery.chanceNote")}</div>
        </section>
      ) : null}

      {!range ? (
        <div className="empty">{t("app.lottery.noDraws")}</div>
      ) : (
        <MembersGate locked={locked} t={t} next={here}>
          <FourDGames
            game={code}
            drawHref={`/lottery/game/${code}`}
            minYear={Number(range.from.slice(0, 4))}
            maxYear={Number(range.to.slice(0, 4))}
            replayMax={Number(settingValues["lottery.gamesReplayMax"])}
            months={Array.from({ length: 12 }, (_, m) => monthName.format(new Date(Date.UTC(2024, m, 1))))}
            labels={{
              common: {
                signIn: t("app.lottery.play.signIn"),
                failed: t("app.lottery.play.failed"),
                note: t("app.lottery.play.note"),
                drawNo: t("app.lottery.drawNo", { no: "{no}" }),
                found: t("app.lottery.searchFound", { number: "{number}", count: "{count}", draws: "{draws}", expected: "{expected}" }),
                foundOne: t("app.lottery.searchFoundOne", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
                none: t("app.lottery.searchNone", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
              },
              tiers: {
                first: t("app.lottery.tier.first"),
                second: t("app.lottery.tier.second"),
                third: t("app.lottery.tier.third"),
                starter: t(`app.lottery.tier.${group}`),
                consolation: t("app.lottery.tier.consolation"),
              },
              replay: {
                title: t("app.lottery.play.replay.title"),
                help: t("app.lottery.play.replay.help"),
                empty: t("app.lottery.play.replay.empty"),
                goSearch: t("app.lottery.play.replay.goSearch"),
                button: t("app.lottery.play.replay.button"),
                period: t("app.lottery.play.replay.period"),
                periodTo: t("app.lottery.play.replay.periodTo"),
                fromYear: t("app.lottery.play.replay.fromYear"),
                toYear: t("app.lottery.play.replay.toYear"),
                periodBad: t("app.lottery.play.replay.periodBad"),
                over: t("app.lottery.play.replay.over", { max: "{max}" }),
                colNumber: t("app.lottery.play.replay.colNumber"),
                colTotal: t("app.lottery.play.replay.colTotal"),
                colLast: t("app.lottery.play.replay.colLast"),
                never: t("app.lottery.play.replay.never"),
                basis: t("app.lottery.play.replay.basis", { draws: "{draws}", prizes: "{prizes}", expected: "{expected}" }),
              },
              spot: {
                title: t("app.lottery.play.spot.title"),
                help: t("app.lottery.play.spot.help"),
                card: t("app.lottery.play.spot.card", { n: "{n}" }),
                hidden: t("app.lottery.play.spot.hidden"),
                random: t("app.lottery.play.spot.random"),
                choose: t("app.lottery.play.spot.choose"),
                right: t("app.lottery.play.spot.right"),
                wrong: t("app.lottery.play.spot.wrong"),
                realBadge: t("app.lottery.play.spot.realBadge"),
                yourPick: t("app.lottery.play.spot.yourPick"),
                open: t("app.lottery.play.spot.open"),
                next: t("app.lottery.play.spot.next"),
                score: t("app.lottery.play.spot.score", { right: "{right}", rounds: "{rounds}", pct: "{pct}" }),
                chance: t("app.lottery.play.spot.chance", { pct: "{pct}" }),
                loading: t("app.lottery.play.spot.loading"),
                retry: t("app.lottery.play.spot.retry"),
              },
              birthday: {
                title: t("app.lottery.play.birthday.title"),
                help: t("app.lottery.play.birthday.help"),
                date: t("app.lottery.play.birthday.date"),
                day: t("app.lottery.play.birthday.day"),
                month: t("app.lottery.play.birthday.month"),
                button: t("app.lottery.play.birthday.button"),
                pick: t("app.lottery.play.birthday.pick"),
                badDate: t("app.lottery.play.birthday.badDate"),
                add: t("app.lottery.play.birthday.add"),
                added: t("app.lottery.play.birthday.added"),
                full: t("app.lottery.play.birthday.full"),
                recent: t("app.lottery.play.birthday.recent"),
                more: t("app.lottery.play.birthday.more", { count: "{count}" }),
              },
            }}
          />
        </MembersGate>
      )}
    </div>
  );
}
