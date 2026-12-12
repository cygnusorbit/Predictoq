"use client";

import Link from "next/link";
import { useState } from "react";
import type { GameCommonLabels } from "@/components/FourDGames";
import { PickCell, fill, nf, type Choice } from "@/components/FourDSearch";
import type { ReplaySummary } from "@/lib/lottery/play";
import { formatDrawDate } from "@/lib/lottery/view";

export type ReplayLabels = {
  title: string;
  help: string;
  empty: string;
  goSearch: string;
  button: string;
  period: string;
  periodTo: string;
  fromYear: string;
  toYear: string;
  periodBad: string;
  over: string;
  colNumber: string;
  colTotal: string;
  colLast: string;
  never: string;
  basis: string;
};

type Props = {
  game: string;
  drawHref: string;
  saved: string[];
  max: number;
  years: Choice[];
  minYear: number;
  maxYear: number;
  labels: ReplayLabels;
  common: GameCommonLabels;
  tiers: Record<string, string>;
};

/** Replay my list: every saved number against the draws of the chosen years, one row per number. */
export function ReplayList({ game, drawHref, saved, max, years, minYear, maxYear, labels, common, tiers }: Props) {
  const [from, setFrom] = useState(String(minYear));
  const [to, setTo] = useState(String(maxYear));
  const [result, setResult] = useState<ReplaySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const numbers = saved.slice(0, max);

  const run = async () => {
    setError(null);
    if (Number(from) > Number(to)) {
      setError(labels.periodBad);
      return;
    }
    setBusy(true);
    try {
      const query = new URLSearchParams({ game, n: numbers.join(","), from: `${from}-01`, to: `${to}-12` });
      const res = await fetch(`/api/lottery/4d-replay?${query.toString()}`, { cache: "no-store" });
      if (res.status === 401) {
        setResult(null);
        setError(common.signIn);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      setResult((await res.json()) as ReplaySummary);
    } catch {
      setError(common.failed);
    } finally {
      setBusy(false);
    }
  };

  const head = result?.rows[0]?.tiers ?? [];
  return (
    <section className="panel gamepanel stack" aria-labelledby="game-replay">
      <h2 id="game-replay">{labels.title}</h2>
      <p className="muted">{labels.help}</p>
      {numbers.length === 0 ? (
        <div className="empty stack">
          <p>{labels.empty}</p>
          <p><Link className="btn" href={drawHref}>{labels.goSearch}</Link></p>
        </div>
      ) : (
        <>
          <div className="gamebar">
            <div className="periodrow" role="group" aria-label={labels.period}>
              <span className="periodlabel">{labels.period}</span>
              <div className="periodbar">
                <span className="pairbar"><PickCell label={labels.fromYear} value={from} options={years} onChange={setFrom} /></span>
                <span className="periodto">{labels.periodTo}</span>
                <span className="pairbar"><PickCell label={labels.toYear} value={to} options={years} onChange={setTo} /></span>
              </div>
            </div>
            <button type="button" className="btn primary" onClick={() => void run()} aria-busy={busy} disabled={busy}>{labels.button}</button>
          </div>
          {saved.length > max ? <p className="muted gamenote">{fill(labels.over, { max: nf(max) })}</p> : null}
        </>
      )}
      {error ? <p className="drawfind-error" role="alert">{error}</p> : null}
      <div aria-live="polite">
        {result ? (
          <div className="gameresult stack">
            <div className="tablewrap">
              <table className="table replaytable">
                <thead>
                  <tr>
                    <th>{labels.colNumber}</th>
                    {head.map((x) => <th key={x.tier} className="num">{tiers[x.tier] ?? x.tier}</th>)}
                    <th className="num">{labels.colTotal}</th>
                    <th>{labels.colLast}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.number}>
                      <td>{row.number}</td>
                      {row.tiers.map((x) => <td key={x.tier} className={x.count === 0 ? "num zero" : "num"}>{nf(x.count)}</td>)}
                      <td className="num"><strong>{nf(row.total)}</strong></td>
                      <td>
                        {row.lastKey && row.lastDate ? (
                          <Link href={`${drawHref}?draw=${encodeURIComponent(row.lastKey)}&hit=${row.number}`}>{formatDrawDate(row.lastDate)}</Link>
                        ) : (
                          <span className="muted">{labels.never}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted gamenote">{fill(labels.basis, { draws: nf(result.draws), prizes: nf(result.prizes), expected: result.expected.toFixed(1) })}</p>
            <p className="muted gamenote">{common.note}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
