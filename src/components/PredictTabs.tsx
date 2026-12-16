import type { ReactNode } from "react";
import { BotControls, BotForm, DigitForm, LeagueForm, NextDrawForm, type ErrorLabels } from "@/components/CallForms";
import { Badges, BotScoreboard, ExampleResult, LeagueTable, NumberChips, ResultCard } from "@/components/CallViews";
import { FirstTimeGuide } from "@/components/FirstTimeGuide";
import { getBadges, getBotLab, getLeague, getMyCalls, getProfile, loadCutoff } from "@/lib/lottery/gamesStore";
import { BADGE_IDS, BOT_STRATEGIES, TIER_POINTS, anyPrizeOneIn, expectedPointsPerNumber, NUMBERS_PER_ENTRY, parseCutoff } from "@/lib/lottery/predict";
import { formatDrawDate } from "@/lib/lottery/view";
import { getSettingValues } from "@/lib/settings";

type T = (key: string, values?: Record<string, string | number>) => string;
type Props = { code: string; userId: number; t: T; locale: string; drawHref: string };
const P = "app.lottery.predict";

const ERROR_CODES = ["failed", "signin", "closed", "already", "invalid", "name", "limit", "strategy", "param", "bad-game"] as const;
const errorLabels = (t: T): ErrorLabels => Object.fromEntries(ERROR_CODES.map((c) => [c, t(`${P}.error.${c}`)]));

async function cutoffText(): Promise<string> {
  const { hour, minute } = parseCutoff(await loadCutoff());
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const Heading = ({ t, id }: { t: T; id: string }) => (
  <>
    <h2>{t(`${P}.${id}.title`)}</h2>
    <p className="muted">{t(`${P}.${id}.help`)}</p>
  </>
);

/** Three plain steps: what a new player does, and when the points arrive. */
const HowSteps = ({ t }: { t: T }) => (
  <ol className="howsteps">
    {[1, 2, 3].map((n) => (
      <li key={n} className="howstep">
        <span className="hownum" aria-hidden="true">{n}</span>
        <strong>{t(`${P}.how.step${n}.title`)}</strong>
        <span className="muted">{t(`${P}.how.step${n}.text`)}</span>
      </li>
    ))}
  </ol>
);

/** Fold-out with the points table, the bots and the chance baseline (passed in as children). */
const ScoringHelp = ({ t, children }: { t: T; children?: ReactNode }) => (
  <details className="howscore">
    <summary>{t(`${P}.scoring.title`)}</summary>
    <div className="stack">
      <p>{t(`${P}.scoring.points`)}</p>
      <ul className="calllist">
        {(["first", "second", "third", "starter", "consolation"] as const).map((k) => (
          <li key={k} className="callrow">
            <span>{t(`app.lottery.tier.${k}`)}</span>
            <strong>{t(`${P}.points`, { n: TIER_POINTS[k] ?? 0 })}</strong>
          </li>
        ))}
      </ul>
      <p className="muted">{t(`${P}.scoring.bots`)}</p>
      <p className="muted">{t(`${P}.scoring.fair`)}</p>
      {children}
    </div>
  </details>
);

/**
 * Play: one page with everything a new player needs. How it works, the next draw and whether you are in,
 * step 1 (five numbers), step 2 (optional bonus picks), your latest results, and the scoring help.
 */
export async function PlayTab({ code, userId, t, drawHref, children }: Props & { children?: ReactNode }) {
  const { open, entries, all } = await getMyCalls(userId, code, new Date());
  const latest = entries.slice(0, 3);
  const cutoff = await cutoffText();
  const lockedNumbers = open?.next !== undefined && open.next !== null;
  return (
    <>
      {all.length === 0 ? <FirstTimeGuide title={t(`${P}.guide.title`)} text={t(`${P}.guide.text`)} dismiss={t(`${P}.guide.dismiss`)} /> : null}
      <section className="panel stack">
        <div className="titlerow">
          <h2>{open ? t(`${P}.nextDraw`, { date: formatDrawDate(open.date) }) : t(`${P}.how.title`)}</h2>
          {open ? <span className={lockedNumbers ? "badge good" : "badge"}>{t(`${P}.status.${lockedNumbers ? "locked" : "open"}`)}</span> : null}
        </div>
        {open ? <p className="muted callopen">{t(`${P}.closes`, { time: cutoff })}</p> : <p className="empty">{t(`${P}.noOpen`)}</p>}
        <h3>{t(`${P}.how.title`)}</h3>
        <HowSteps t={t} />
      </section>

      {open ? (
        <>
          <section className="panel stack" aria-labelledby="play-step1">
            <h2 id="play-step1">{t(`${P}.step1.title`)}</h2>
            <p className="muted">{t(`${P}.step1.help`)}</p>
            {open.next ? (
              <>
                <p role="status" className="notice good">{t(`${P}.next.locked`, { date: formatDrawDate(open.date) })}</p>
                <NumberChips numbers={open.next.calls} t={t} />
                <p className="muted">{t(`${P}.step1.next`)}</p>
              </>
            ) : (
              <NextDrawForm
                game={code}
                drawDate={open.date}
                labels={{ numberLabel: t(`${P}.next.numberLabel`, { n: "{n}" }), quick: t(`${P}.next.quick`), lock: t(`${P}.next.lock`), bad: t(`${P}.next.bad`), errors: errorLabels(t) }}
              />
            )}
            <p className="muted gamenote">{t(`${P}.next.baseline`, { oneIn: anyPrizeOneIn(NUMBERS_PER_ENTRY), expected: (expectedPointsPerNumber() * NUMBERS_PER_ENTRY).toFixed(2) })}</p>
          </section>

          <section className="panel stack" aria-labelledby="play-step2">
            <h2 id="play-step2">{t(`${P}.step2.title`)}</h2>
            <p className="muted">{t(`${P}.step2.help`)}</p>
            {open.digit ? (
              <>
                <p role="status" className="notice good">{t(`${P}.digitTab.locked`, { date: formatDrawDate(open.date) })}</p>
                <ResultCard e={open.digit} t={t} drawHref={drawHref} />
              </>
            ) : (
              <DigitForm
                game={code}
                drawDate={open.date}
                labels={{
                  parity: t(`${P}.digit.parity`), size: t(`${P}.digit.size`), lead: t(`${P}.digit.lead`), exact: t(`${P}.digit.exact`),
                  odd: t(`${P}.digit.odd`), even: t(`${P}.digit.even`), big: t(`${P}.digit.big`), small: t(`${P}.digit.small`), high: t(`${P}.digit.high`), low: t(`${P}.digit.low`),
                  position: t(`${P}.digit.position`, { n: "{n}" }), digit: t(`${P}.digit.digitLabel`), points: t(`${P}.digit.pointsIfRight`, { points: "{points}" }),
                  use: t(`${P}.digit.use`, { call: "{call}" }), lock: t(`${P}.digitTab.lock`), none: t(`${P}.digitTab.none`), errors: errorLabels(t),
                }}
              />
            )}
            <p className="muted gamenote">{t(`${P}.digitTab.baseline`)}</p>
          </section>
        </>
      ) : null}

      <section className="stack">
        <h2>{t(`${P}.next.latest`)}</h2>
        {latest.length === 0 ? (
          <>
            <p className="empty">{t(`${P}.noResults`)}</p>
            <ExampleResult t={t} />
          </>
        ) : latest.map((e) => <ResultCard key={e.id} e={e} t={t} drawHref={drawHref} />)}
        {latest.length > 0 ? <p className="muted gamenote">{t(`${P}.next.botNote`)}</p> : null}
      </section>

      <ScoringHelp t={t}>{children}</ScoringHelp>
    </>
  );
}

/** Strategy Bot Lab: build bots from plain rules and compare them with the house bots. */
export async function BotsTab({ code, userId, t, locale }: Props) {
  const [{ season, bots }, settings] = await Promise.all([getBotLab(userId, code, new Date()), getSettingValues()]);
  const max = Number(settings["lottery.gamesBots"] ?? "3");
  const mine = bots.filter((b) => !b.house).length;
  const monthName = new Intl.DateTimeFormat(locale === "th" ? "th-TH-u-ca-gregory" : "en-GB", { month: "long", timeZone: "UTC" });
  const errors = errorLabels(t);
  return (
    <>
      <section className="panel stack">
        <Heading t={t} id="botsTab" />
        {mine < max ? (
          <BotForm
            game={code}
            labels={{
              name: t(`${P}.botsTab.name`), rule: t(`${P}.botsTab.rule`), create: t(`${P}.botsTab.create`), birthday: t(`${P}.botsTab.birthday`),
              day: t(`${P}.botsTab.day`), month: t(`${P}.botsTab.month`), errors,
              strategies: BOT_STRATEGIES.filter((s) => s !== "random").map((s) => ({ value: s, text: t(`${P}.strategy.${s}`) })),
              months: Array.from({ length: 12 }, (_, m) => ({ value: String(m + 1), text: monthName.format(new Date(Date.UTC(2024, m, 1))) })),
            }}
          />
        ) : (
          <p className="notice">{t(`${P}.botsTab.limit`, { max })}</p>
        )}
        <p className="muted gamenote">{t(`${P}.botsTab.note`)}</p>
      </section>
      <section className="stack">
        <h2>{t(`${P}.botsTab.season`, { year: season })}</h2>
        <BotScoreboard
          bots={bots}
          t={t}
          mineControls={(b) => (
            <BotControls game={code} botId={b.id} name={b.name} active={b.active} labels={{ active: t(`${P}.botsTab.active`, { name: "{name}" }), remove: t(`${P}.botsTab.remove`), confirm: t(`${P}.botsTab.confirm`, { name: "{name}" }), errors }} />
          )}
        />
      </section>
    </>
  );
}

/** League: weekly and season tables. Nobody is listed until they switch it on. */
export async function LeagueTab({ code, userId, t }: Props) {
  const [league, profile] = await Promise.all([getLeague(code, new Date()), getProfile(userId)]);
  return (
    <>
      <section className="panel stack">
        <Heading t={t} id="leagueTab" />
        <LeagueForm game={code} name={profile.displayName} show={profile.show} labels={{ show: t(`${P}.leagueTab.show`), name: t(`${P}.leagueTab.name`), save: t(`${P}.leagueTab.save`), saved: t(`${P}.leagueTab.saved`), errors: errorLabels(t) }} />
        <p className="muted gamenote">{t(`${P}.leagueTab.privacy`)}</p>
      </section>
      <section className="stack">
        <h2>{league.weekStart ? t(`${P}.leagueTab.week`, { date: formatDrawDate(league.weekStart) }) : t(`${P}.leagueTab.weekNone`)}</h2>
        <LeagueTable rows={league.week} t={t} />
      </section>
      <section className="stack">
        <h2>{t(`${P}.leagueTab.season`, { year: league.season })}</h2>
        <LeagueTable rows={league.seasonRows} t={t} />
      </section>
    </>
  );
}

/** Scoreboard: beat the bots, the leaderboard and your badges, one page under three headings. */
export async function ScoreboardTab(props: Props) {
  const earned = await getBadges(props.userId, props.code);
  return (
    <>
      <p className="muted">{props.t(`${P}.scoreboard.intro`)}</p>
      <BotsTab {...props} />
      <LeagueTab {...props} />
      <section className="panel stack">
        <h2>{props.t(`${P}.badgesTitle`)}</h2>
        <p className="muted">{props.t(`${P}.badgesHelp`)}</p>
        <Badges earned={earned} all={BADGE_IDS} t={props.t} />
      </section>
    </>
  );
}

/** My results: every pick you locked, with its result. */
export async function ResultsTab({ code, userId, t, drawHref }: Props) {
  const { all: entries } = await getMyCalls(userId, code, new Date(), 40);
  return (
    <>
      <section className="panel stack">
        <Heading t={t} id="callsTab" />
      </section>
      <section className="stack">
        {entries.length === 0 ? (
          <>
            <p className="empty">{t(`${P}.callsTab.empty`)}</p>
            <ExampleResult t={t} />
          </>
        ) : entries.map((e) => <ResultCard key={e.id} e={e} t={t} drawHref={drawHref} />)}
      </section>
    </>
  );
}
