import { BotControls, BotForm, DigitForm, LeagueForm, NextDrawForm, type ErrorLabels } from "@/components/CallForms";
import { Badges, BotScoreboard, LeagueTable, NumberChips, ResultCard } from "@/components/CallViews";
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

/** The draw taking calls now, and when calls close. */
async function OpenLine({ t, date }: { t: T; date: string }) {
  return (
    <p className="callopen">
      <strong>{t(`${P}.nextDraw`, { date: formatDrawDate(date) })}</strong>
      <span className="muted"> · {t(`${P}.closes`, { time: await cutoffText() })}</span>
    </p>
  );
}

/** Call the Next Draw: lock five numbers, see the result next to the two house bots. */
export async function NextTab({ code, userId, t, drawHref }: Props) {
  const { open, entries } = await getMyCalls(userId, code, new Date());
  const results = entries.filter((e) => e.kind === "next_draw").slice(0, 5);
  const points = `1st ${TIER_POINTS.first} · 2nd ${TIER_POINTS.second} · 3rd ${TIER_POINTS.third} · ${t("app.lottery.tier.starter")} ${TIER_POINTS.starter} · ${t("app.lottery.tier.consolation")} ${TIER_POINTS.consolation}`;
  return (
    <>
      <section className="panel stack">
        <Heading t={t} id="next" />
        <p className="muted">{t(`${P}.next.points`, { table: points })}</p>
        {open ? (
          <>
            <OpenLine t={t} date={open.date} />
            {open.next ? (
              <>
                <p role="status" className="notice good">{t(`${P}.next.locked`, { date: formatDrawDate(open.date) })}</p>
                <NumberChips numbers={open.next.calls} t={t} />
              </>
            ) : (
              <NextDrawForm
                game={code}
                drawDate={open.date}
                labels={{ numberLabel: t(`${P}.next.numberLabel`, { n: "{n}" }), quick: t(`${P}.next.quick`), lock: t(`${P}.next.lock`), bad: t(`${P}.next.bad`), errors: errorLabels(t) }}
              />
            )}
          </>
        ) : (
          <p className="empty">{t(`${P}.noOpen`)}</p>
        )}
        <p className="muted gamenote">{t(`${P}.next.baseline`, { oneIn: anyPrizeOneIn(NUMBERS_PER_ENTRY), expected: (expectedPointsPerNumber() * NUMBERS_PER_ENTRY).toFixed(2) })}</p>
      </section>
      <section className="stack">
        <h2>{t(`${P}.next.latest`)}</h2>
        {results.length === 0 ? <p className="empty">{t(`${P}.noResults`)}</p> : results.map((e) => <ResultCard key={e.id} e={e} t={t} drawHref={drawHref} />)}
        {results.length > 0 ? <p className="muted gamenote">{t(`${P}.next.botNote`)}</p> : null}
      </section>
    </>
  );
}

/** Digit Forecast: quick calls on the next first prize. */
export async function DigitTab({ code, userId, t, drawHref }: Props) {
  const { open, entries } = await getMyCalls(userId, code, new Date());
  const results = entries.filter((e) => e.kind === "digit").slice(0, 5);
  return (
    <>
      <section className="panel stack">
        <Heading t={t} id="digitTab" />
        {open ? (
          <>
            <OpenLine t={t} date={open.date} />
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
          </>
        ) : (
          <p className="empty">{t(`${P}.noOpen`)}</p>
        )}
        <p className="muted gamenote">{t(`${P}.digitTab.baseline`)}</p>
      </section>
      <section className="stack">
        <h2>{t(`${P}.digitTab.latest`)}</h2>
        {results.length === 0 ? <p className="empty">{t(`${P}.noResults`)}</p> : results.map((e) => <ResultCard key={e.id} e={e} t={t} drawHref={drawHref} />)}
      </section>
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

/** My calls: every call with its result, and the badges. */
export async function CallsTab({ code, userId, t, drawHref }: Props) {
  const [{ all: entries }, earned] = await Promise.all([getMyCalls(userId, code, new Date(), 40), getBadges(userId, code)]);
  return (
    <>
      <section className="panel stack">
        <Heading t={t} id="callsTab" />
        <Badges earned={earned} all={BADGE_IDS} t={t} />
      </section>
      <section className="stack">
        {entries.length === 0 ? <p className="empty">{t(`${P}.callsTab.empty`)}</p> : entries.map((e) => <ResultCard key={e.id} e={e} t={t} drawHref={drawHref} />)}
      </section>
    </>
  );
}
