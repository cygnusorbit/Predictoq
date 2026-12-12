"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GameCommonLabels, GameTierLabels } from "@/components/FourDGames";
import { fill } from "@/components/FourDSearch";
import { FourDResultBox } from "@/components/FourDResultBox";
import { spotChancePct, type SpotRound } from "@/lib/lottery/play";
import { formatDrawDate } from "@/lib/lottery/view";

export type SpotLabels = {
  title: string;
  help: string;
  card: string;
  hidden: string;
  random: string;
  choose: string;
  right: string;
  wrong: string;
  realBadge: string;
  yourPick: string;
  open: string;
  next: string;
  score: string;
  chance: string;
  loading: string;
  retry: string;
};

type Round = SpotRound & { drawKey: string; drawDate: string };
type Props = { game: string; drawHref: string; labels: SpotLabels; common: GameCommonLabels; tiers: GameTierLabels };

/** Spot the real draw: four cards, one real past draw. The score lives only in this visit; no tokens, nothing staked. */
export function SpotTheDraw({ game, drawHref, labels, common, tiers }: Props) {
  const [round, setRound] = useState<Round | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState({ rounds: 0, right: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  const deal = useCallback(async () => {
    const mine = ++latest.current;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lottery/4d-spot?game=${encodeURIComponent(game)}`, { cache: "no-store" });
      if (mine !== latest.current) return;
      if (res.status === 401) {
        setError(common.signIn);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Round;
      if (mine !== latest.current) return;
      setRound(data);
      setPicked(null);
    } catch {
      if (mine === latest.current) setError(common.failed);
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  }, [game, common.signIn, common.failed]);

  useEffect(() => {
    void deal();
  }, [deal]);

  const choose = (i: number) => {
    if (!round || picked !== null) return;
    setPicked(i);
    setScore((s) => ({ rounds: s.rounds + 1, right: s.right + (i === round.answer ? 1 : 0) }));
  };

  const revealed = picked !== null && round !== null;
  const heading = (i: number): string => {
    if (!round || !revealed) return labels.hidden;
    return i === round.answer ? `${fill(common.drawNo, { no: round.drawKey })} · ${formatDrawDate(round.drawDate)}` : labels.random;
  };
  const cardClass = (i: number): string => {
    if (!round || !revealed) return "spotcard";
    if (i === round.answer) return "spotcard real";
    return i === picked ? "spotcard wrong" : "spotcard";
  };

  return (
    <section className="panel gamepanel stack" aria-labelledby="game-spot">
      <h2 id="game-spot">{labels.title}</h2>
      <p className="muted">{labels.help}</p>
      {error ? (
        <div className="stack">
          <p className="drawfind-error" role="alert">{error}</p>
          <p><button type="button" className="btn" onClick={() => void deal()}>{labels.retry}</button></p>
        </div>
      ) : null}
      {!round && !error ? <p className="muted" aria-busy="true">{labels.loading}</p> : null}
      {round ? (
        <>
          <div className="spotgrid" aria-busy={busy}>
            {round.cards.map((card, i) => (
              <div className={cardClass(i)} key={`${round.drawKey}-${i}`}>
                <FourDResultBox
                  title={fill(labels.card, { n: i + 1 })}
                  heading={heading(i)}
                  first={card.first}
                  second={card.second}
                  third={card.third}
                  starter={card.starter}
                  consolation={card.consolation}
                  labels={tiers}
                  pickable={false}
                  compact
                />
                {!revealed ? (
                  <button type="button" className="btn primary" onClick={() => choose(i)}>{labels.choose}</button>
                ) : (
                  <p className="spotmark">
                    {i === round.answer ? <span className="badge good">{labels.realBadge}</span> : null}
                    {i === picked ? <span className={i === round.answer ? "badge good" : "badge bad"}>{labels.yourPick}</span> : null}
                    {i === round.answer ? <Link href={`${drawHref}?draw=${encodeURIComponent(round.drawKey)}`}>{labels.open}</Link> : null}
                  </p>
                )}
              </div>
            ))}
          </div>
          <div className="spotscore" aria-live="polite">
            {revealed ? <p className="numheadline">{picked === round.answer ? labels.right : labels.wrong}</p> : null}
            {score.rounds > 0 ? (
              <p>{fill(labels.score, { right: score.right, rounds: score.rounds, pct: Math.round((score.right / score.rounds) * 100) })}</p>
            ) : null}
            <p className="muted gamenote">{fill(labels.chance, { pct: spotChancePct() })}</p>
            {revealed ? <button type="button" className="btn primary" onClick={() => void deal()} disabled={busy} aria-busy={busy}>{labels.next}</button> : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
