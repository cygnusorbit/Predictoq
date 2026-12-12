"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { GameCommonLabels } from "@/components/FourDGames";
import { PickCell, fill, nf, type Choice } from "@/components/FourDSearch";
import { birthdayNumbers } from "@/lib/lottery/play";
import { formatDrawDate } from "@/lib/lottery/view";

export type BirthdayLabels = {
  title: string;
  help: string;
  date: string;
  day: string;
  month: string;
  button: string;
  pick: string;
  badDate: string;
  add: string;
  added: string;
  full: string;
  recent: string;
  more: string;
};

/** The parts of the 4D search answer this game uses. */
type Found = {
  number: string;
  draws: number;
  expected: number;
  total: number;
  tiers: Array<{ tier: string; count: number }>;
  hits: Array<{ drawKey: string; drawDate: string; tier: string; value: string }>;
};

type Props = {
  game: string;
  drawHref: string;
  minYear: number;
  maxYear: number;
  months: Choice[];
  saved: string[];
  full: boolean;
  onAdd: (number: string) => void;
  labels: BirthdayLabels;
  common: GameCommonLabels;
  tiers: Record<string, string>;
};

/** Newest prizes listed per number; the rest are counted and left to the number search. */
const SHOWN_HITS = 5;

/** Birthday finder: a day and month become DDMM and MMDD, each checked against every stored draw with the number search. */
export function BirthdayFinder({ game, drawHref, minYear, maxYear, months, saved, full, onAdd, labels, common, tiers }: Props) {
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const dayOptions: Choice[] = [{ value: "", text: labels.day }, ...Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), text: String(i + 1) }))];
  const monthOptions: Choice[] = [{ value: "", text: labels.month }, ...months.map((m) => ({ value: String(Number(m.value)), text: m.text }))];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (day === "" || month === "") {
      setError(labels.pick);
      return;
    }
    const numbers = birthdayNumbers(Number(day), Number(month));
    if (!numbers) {
      setError(labels.badDate);
      return;
    }
    setBusy(true);
    try {
      const answers = await Promise.all(
        numbers.map(async (n) => {
          const res = await fetch(`/api/lottery/4d-search?n=${n}&from=${minYear}-01&to=${maxYear}-12&game=${encodeURIComponent(game)}`, { cache: "no-store" });
          if (res.status === 401) return "signin" as const;
          if (!res.ok) throw new Error(String(res.status));
          return (await res.json()) as Found;
        }),
      );
      if (answers.some((a) => a === "signin")) {
        setFound(null);
        setError(common.signIn);
        return;
      }
      setFound(answers.filter((a): a is Found => a !== "signin"));
    } catch {
      setError(common.failed);
    } finally {
      setBusy(false);
    }
  };

  const headline = (f: Found): string =>
    fill(f.total === 0 ? common.none : f.total === 1 ? common.foundOne : common.found, {
      number: f.number,
      count: nf(f.total),
      draws: nf(f.draws),
      expected: f.expected.toFixed(1),
    });

  return (
    <section className="panel gamepanel stack" aria-labelledby="game-birthday">
      <h2 id="game-birthday">{labels.title}</h2>
      <p className="muted">{labels.help}</p>
      <form className="gamebar" onSubmit={(e) => void submit(e)} noValidate>
        <span className="pairbar" role="group" aria-label={labels.date}>
          <PickCell label={labels.day} value={day} options={dayOptions} onChange={setDay} />
          <PickCell label={labels.month} value={month} options={monthOptions} onChange={setMonth} />
        </span>
        <button type="submit" className="btn primary" aria-busy={busy} disabled={busy}>{labels.button}</button>
      </form>
      {error ? <p className="drawfind-error" role="alert">{error}</p> : null}
      <div aria-live="polite">
        {found ? (
          <div className="gameresult stack">
            <div className="bdaycards">
              {found.map((f) => {
                const kept = saved.includes(f.number);
                return (
                  <article className="bdaycard" key={f.number}>
                    <div className="bdayhead">
                      <h3>{f.number}</h3>
                      <button type="button" className="btn" onClick={() => onAdd(f.number)} disabled={kept || full}>
                        {kept ? labels.added : full ? labels.full : labels.add}
                      </button>
                    </div>
                    <p>{headline(f)}</p>
                    <ul className="tiercounts">
                      {f.tiers.map((x) => (
                        <li key={x.tier} className={x.count === 0 ? "zero" : undefined}>
                          <span className="muted">{tiers[x.tier] ?? x.tier}</span> <strong>{nf(x.count)}</strong>
                        </li>
                      ))}
                    </ul>
                    {f.hits.length > 0 ? (
                      <div className="stack">
                        <span className="prizelabel">{labels.recent}</span>
                        <ul className="bdayhits">
                          {f.hits.slice(0, SHOWN_HITS).map((h) => (
                            <li key={`${h.drawKey}-${h.tier}`}>
                              <Link href={`${drawHref}?draw=${encodeURIComponent(h.drawKey)}&hit=${f.number}`}>{formatDrawDate(h.drawDate)}</Link> · {tiers[h.tier] ?? h.tier}
                            </li>
                          ))}
                        </ul>
                        {f.hits.length > SHOWN_HITS ? <p className="muted gamenote">{fill(labels.more, { count: nf(f.hits.length - SHOWN_HITS) })}</p> : null}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
            <p className="muted gamenote">{common.note}</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
