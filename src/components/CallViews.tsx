import Link from "next/link";
import type { BotView, EntryView, LeagueRow } from "@/lib/lottery/gamesStore";
import { parseDigitCalls, type BadgeId, type DigitCall } from "@/lib/lottery/predict";
import { formatDrawDate } from "@/lib/lottery/view";

type T = (key: string, values?: Record<string, string | number>) => string;
const P = "app.lottery.predict";

/** Numbers as chips; the ones that won a prize are marked. */
export function NumberChips({ numbers, hits, t }: { numbers: string[]; hits?: Set<string>; t: T }) {
  return (
    <ul className="callnums chips">
      {numbers.map((n) => (
        <li key={n} className={hits?.has(n) ? "callnum hit" : "callnum"}>
          <span>{n}</span>
          {hits?.has(n) ? <span className="callmark">{t(`${P}.won`)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** "Last digit: odd", "One exact digit: position 2 is 7", from a stored call. */
export function digitCallText(t: T, call: string): string {
  const c: DigitCall | undefined = parseDigitCalls([call])?.[0];
  if (!c) return call;
  if (c.kind === "exact") return t(`${P}.digit.exactText`, { pos: c.pos, digit: c.digit });
  return `${t(`${P}.digit.${c.kind}`)}: ${t(`${P}.digit.${c.pick}`)}`;
}

const pts = (t: T, n: number | null): string => (n === null ? "–" : t(`${P}.points`, { n }));

/** One scored (or waiting) call: the numbers or calls, the points, and the bots for the same draw. */
export function ResultCard({ e, t, drawHref }: { e: EntryView; t: T; drawHref: string }) {
  const scored = e.points !== null;
  const hitTiers = e.detail?.hits ?? [];
  const wonNumbers = new Set(hitTiers.map((h) => h.number));
  return (
    <article className="callcard stack">
      <header className="callhead">
        <strong>{e.drawKey ? <Link href={`${drawHref}?draw=${encodeURIComponent(e.drawKey)}`}>{formatDrawDate(e.drawDate)}</Link> : formatDrawDate(e.drawDate)}</strong>
        <span className="badge">{t(`${P}.kind.${e.kind}`)}</span>
        <span className={scored ? "callscore" : "callscore muted"}>{scored ? pts(t, e.points) : t(`${P}.waiting`)}</span>
      </header>
      {e.kind === "next_draw" ? (
        <>
          <NumberChips numbers={e.calls} hits={scored ? wonNumbers : undefined} t={t} />
          {scored && hitTiers.length > 0 ? (
            <p className="muted">{hitTiers.map((h) => `${h.number}: ${t(`app.lottery.tier.${h.tier}`)}`).join(" · ")}</p>
          ) : scored ? (
            <p className="muted">{t(`${P}.nothingWon`)}</p>
          ) : null}
          {scored ? (
            <ul className="tiercounts">
              <li><span className="muted">{t(`${P}.you`)}</span> <strong>{pts(t, e.points)}</strong></li>
              <li><span className="muted">{t(`${P}.randomBot`)}</span> <strong>{pts(t, e.randomPoints)}</strong></li>
              <li><span className="muted">{t(`${P}.dataBot`)}</span> <strong>{pts(t, e.dataPoints)}</strong></li>
            </ul>
          ) : null}
        </>
      ) : (
        <ul className="calllist">
          {(scored ? e.detail?.results ?? [] : e.calls.map((c) => ({ call: c, right: false, points: 0 }))).map((r) => (
            <li key={r.call} className={scored && r.right ? "callrow hit" : "callrow"}>
              <span>{digitCallText(t, r.call)}</span>
              {scored ? <span className={r.right ? "callmark" : "muted"}>{r.right ? t(`${P}.digit.right`, { n: r.points }) : t(`${P}.digit.wrong`)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** A made-up result, clearly labelled, so a new member can see what a scored pick looks like before playing. */
const EXAMPLE_NUMBERS = ["4821", "0357", "7711", "2090", "9163"];
export function ExampleResult({ t }: { t: T }) {
  return (
    <article className="callcard stack callexample" aria-label={t(`${P}.example.title`)}>
      <header className="callhead">
        <strong>{t(`${P}.example.title`)}</strong>
        <span className="badge">{t(`${P}.example.badge`)}</span>
        <span className="callscore">{pts(t, 100)}</span>
      </header>
      <NumberChips numbers={EXAMPLE_NUMBERS} hits={new Set(["4821"])} t={t} />
      <p className="muted">4821: {t("app.lottery.tier.first")}</p>
      <ul className="tiercounts">
        <li><span className="muted">{t(`${P}.you`)}</span> <strong>{pts(t, 100)}</strong></li>
        <li><span className="muted">{t(`${P}.randomBot`)}</span> <strong>{pts(t, 0)}</strong></li>
        <li><span className="muted">{t(`${P}.dataBot`)}</span> <strong>{pts(t, 10)}</strong></li>
      </ul>
      <p className="muted gamenote">{t(`${P}.example.text`)}</p>
    </article>
  );
}

export function Badges({ earned, all, t }: { earned: BadgeId[]; all: BadgeId[]; t: T }) {
  return (
    <ul className="badgegrid">
      {all.map((id) => (
        <li key={id} className={earned.includes(id) ? "badgecard earned" : "badgecard"}>
          <strong>{t(`${P}.badge.${id}.title`)}</strong>
          <span className="muted">{t(`${P}.badge.${id}.text`)}</span>
          <span className={earned.includes(id) ? "badge good" : "badge"}>{earned.includes(id) ? t(`${P}.badge.earned`) : t(`${P}.badge.locked`)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Season table of the bots: the house bots next to the member's own. */
export function BotScoreboard({ bots, t, mineControls }: { bots: BotView[]; t: T; mineControls: (b: BotView) => React.ReactNode }) {
  const rows = [...bots].sort((a, b) => b.seasonPoints - a.seasonPoints || a.name.localeCompare(b.name));
  return (
    <div className="tablewrap">
      <table className="table calltable">
        <thead>
          <tr>
            <th scope="col">{t(`${P}.bots.colBot`)}</th>
            <th scope="col">{t(`${P}.bots.colRule`)}</th>
            <th scope="col" className="num">{t(`${P}.bots.colDraws`)}</th>
            <th scope="col" className="num">{t(`${P}.bots.colPoints`)}</th>
            <th scope="col" className="num">{t(`${P}.bots.colAvg`)}</th>
            <th scope="col">{t(`${P}.bots.colLast`)}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <th scope="row">
                <div className="stack">
                  <span className="callhead"><span>{b.house ? t(`${P}.bots.house.${b.strategy}`) : b.name}</span>{b.house ? <span className="badge">{t(`${P}.bots.houseTag`)}</span> : null}</span>
                  {b.house ? null : mineControls(b)}
                </div>
              </th>
              <td>{t(`${P}.strategy.${b.strategy}`)}{b.param ? ` (${b.param.slice(0, 2)}/${b.param.slice(2)})` : ""}</td>
              <td className="num">{b.seasonDraws}</td>
              <td className="num">{b.seasonPoints}</td>
              <td className="num">{b.seasonDraws > 0 ? (b.seasonPoints / b.seasonDraws).toFixed(1) : "–"}</td>
              <td>
                {b.last ? (
                  <span className="calllast">
                    <span className="muted">{formatDrawDate(b.last.date)}</span>
                    <span>{b.last.numbers.join(" ")}</span>
                    <span className="muted">{pts(t, b.last.points)}</span>
                  </span>
                ) : (
                  <span className="muted">–</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LeagueTable({ rows, t }: { rows: LeagueRow[]; t: T }) {
  if (rows.length === 0) return <p className="empty">{t(`${P}.league.empty`)}</p>;
  return (
    <div className="tablewrap">
      <table className="table calltable">
        <thead>
          <tr>
            <th scope="col" className="num">#</th>
            <th scope="col">{t(`${P}.league.colName`)}</th>
            <th scope="col" className="num">{t(`${P}.league.colPoints`)}</th>
            <th scope="col" className="num">{t(`${P}.league.colCalls`)}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.name}-${i}`}>
              <td className="num">{i + 1}</td>
              <th scope="row">{r.name}</th>
              <td className="num">{r.points}</td>
              <td className="num">{r.entries}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
