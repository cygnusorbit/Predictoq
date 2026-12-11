"use client";

import { Fragment, useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { HitTable, type Ball, type HitRow } from "@/components/HitTable";
import { InfoIcon } from "@/components/Icons";
import { InfoModal } from "@/components/InfoModal";
import { PeriodPicker, startRange, type Period, type PeriodLabels, type Span } from "@/components/PeriodPicker";

type Labels = PeriodLabels & {
  title: string;
  help: string;
  digit: string;
  goldenDigit: string;
  button: string;
  add: string;
  clear: string;
  incomplete: string;
  failed: string;
  found: string;
  foundOne: string;
  none: string;
  basis: string;
  legend: string;
  note: string;
  periodBad: string;
  infoTitle: string;
  infoClose: string;
  colDraw: string;
  colDate: string;
  colPrize: string;
  colNumber: string;
  range: string;
  perPage: string;
  prev: string;
  next: string;
  pageOf: string;
  pagination: string;
  listTitle: string;
  listEmpty: string;
  remove: string;
  duplicate: string;
  levels: Record<string, string>;
};
type Result = {
  number: string;
  golden: string | null;
  draws: number;
  total: number;
  expected: number;
  levels: Array<{ level: string; count: number; expected: number }>;
  hits: Array<{ drawKey: string; drawDate: string; level: string; number: string; golden: string | null; span: [number, number] }>;
};

const fill = (template: string, vars: Record<string, string | number>): string =>
  Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), template);
/** Fill a template and wrap every inserted value in a green pill. */
const rich = (template: string, vars: Record<string, string | number>) =>
  template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    const value = key !== undefined ? vars[key] : undefined;
    return value !== undefined ? <span key={i} className="numpill">{value}</span> : <Fragment key={i}>{part}</Fragment>;
  });

const STORE_KEY = "predictoq.gold.numbers";
const MAX_SAVED = 30;
const nf = (n: number): string => n.toLocaleString("en-US");
/** Expected counts are small, so one decimal (two when under 1) keeps them readable. */
const round = (n: number): string => (n < 1 ? n.toFixed(2) : n.toFixed(1));
/** A saved ticket is "009015" or "009015 + 04". */
const savedPattern = /^\d{6}( \+ (0\d|1\d))?$/;

/** Six digit boxes, plus the golden number for 4D Jackpot Gold, and the past draws where that ticket would have won. */
export function GoldSearch({ labels, drawHref, span, game }: { labels: Labels; drawHref: string; span: Span; game: "my_magnum_mgold" | "my_magnum_jackpot_gold" }) {
  const hasGolden = game === "my_magnum_jackpot_gold";
  const size = hasGolden ? 8 : 6;
  const storeKey = `${STORE_KEY}.${game}`;
  const [digits, setDigits] = useState<string[]>(() => Array(size).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [perPage, setPerPage] = useState<number>(25);
  const [range, setRange] = useState<Period>(() => startRange(span));
  const [saved, setSaved] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const latest = useRef(0);

  // My numbers live in this browser only. Storage can be blocked, so every access is guarded.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storeKey);
      const list: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) setSaved(Array.from(new Set(list.filter((x): x is string => typeof x === "string" && savedPattern.test(x) && x.includes("+") === hasGolden))).slice(0, MAX_SAVED));
    } catch {
      // keep the empty list
    }
    setLoaded(true);
  }, [storeKey, hasGolden]);
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(saved));
    } catch {
      // the list still works for this visit
    }
  }, [saved, loaded, storeKey]);

  const focusBox = (i: number) => boxes.current[Math.max(0, Math.min(size - 1, i))]?.focus();
  const put = (start: number, text: string) => {
    const typed = text.replace(/\D/g, "").slice(0, size - start).split("");
    if (typed.length === 0) return;
    setDigits((d) => d.map((old, i) => (i >= start && i < start + typed.length ? (typed[i - start] ?? old) : old)));
    focusBox(start + typed.length);
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && digits[i] === "" && i > 0) {
      e.preventDefault();
      setDigits((d) => d.map((x, j) => (j === i - 1 ? "" : x)));
      focusBox(i - 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusBox(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusBox(i + 1);
    }
  };
  const onPaste = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text");
    put(text.replace(/\D/g, "").length >= 6 ? 0 : i, text);
  };

  /** "009015" or "009015 + 04" from the boxes, or null while they are incomplete or the golden number is above 19. */
  const ticketFrom = (d: string[]): { number: string; golden: string | null } | null => {
    const number = d.slice(0, 6).join("");
    if (!/^\d{6}$/.test(number)) return null;
    if (!hasGolden) return { number, golden: null };
    const golden = d.slice(6).join("");
    return /^(0\d|1\d)$/.test(golden) ? { number, golden } : null;
  };

  const run = async (t: { number: string; golden: string | null }, p: Period = range) => {
    setError(null);
    if (`${p.fy}-${p.fm}` > `${p.ty}-${p.tm}`) {
      setError(labels.periodBad);
      return;
    }
    setBusy(true);
    const mine = ++latest.current;
    try {
      const res = await fetch(`/api/lottery/gold-search?game=${game}&n=${t.number}${t.golden !== null ? `&g=${t.golden}` : ""}&from=${p.fy}-${p.fm}&to=${p.ty}-${p.tm}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Result;
      if (mine !== latest.current) return;
      setResult(data);
      requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    } catch {
      if (mine === latest.current) setError(labels.failed);
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = ticketFrom(digits);
    if (!t) {
      setError(labels.incomplete);
      return;
    }
    void run(t);
  };
  const keyOf = (t: { number: string; golden: string | null }): string => (t.golden !== null ? `${t.number} + ${t.golden}` : t.number);
  const add = () => {
    const t = ticketFrom(digits);
    if (!t) {
      setError(labels.incomplete);
      return;
    }
    const key = keyOf(t);
    if (saved.includes(key)) {
      setError(fill(labels.duplicate, { number: key }));
      return;
    }
    setError(null);
    setSaved((s) => [key, ...s].slice(0, MAX_SAVED));
    setDigits(Array(size).fill(""));
    focusBox(0);
  };
  const clear = () => {
    setDigits(Array(size).fill(""));
    setError(null);
    focusBox(0);
  };
  // Changing the period updates an open result straight away.
  const change = (patch: Partial<Period>) => {
    const next = { ...range, ...patch };
    setRange(next);
    if (result) void run({ number: result.number, golden: result.golden }, next);
  };
  const searchSaved = (key: string) => {
    const [number = "", golden = ""] = key.split(" + ");
    setDigits(`${number}${golden}`.split(""));
    void run({ number, golden: golden === "" ? null : golden });
  };

  // One box per digit: the digits that matched are highlighted, the golden number is a circle after a +.
  const rows: HitRow[] = (result?.hits ?? []).map((h) => {
    const balls: Ball[] = h.number.split("").map((v, i) => ({ v, hit: i >= h.span[0] && i < h.span[1] }));
    if (h.golden !== null) balls.push({ v: h.golden, hit: result?.golden === h.golden, extra: true });
    return {
      key: `${h.drawKey}-${h.level}`,
      draw: h.drawKey,
      date: h.drawDate,
      number: h.golden !== null ? `${h.number} + ${h.golden}` : h.number,
      balls,
      prize: labels.levels[h.level] ?? h.level,
      tier: h.level,
      href: `${drawHref}?draw=${encodeURIComponent(h.drawKey)}`,
      numberClass: "hitnum",
    };
  });
  const shownNumber = result ? keyOf(result) : "";
  const headline = result
    ? rich(result.total === 0 ? labels.none : result.total === 1 ? labels.foundOne : labels.found, {
        number: shownNumber,
        count: nf(result.total),
        draws: nf(result.draws),
        expected: round(result.expected),
      })
    : null;
  const pct = result && result.draws > 0 ? ((result.expected / result.draws) * 100).toFixed(2) : "0";

  return (
    <section className="panel numsearch goldsearch">
      <div className="numsearch-main">
        <h2>{labels.title}</h2>
        <p className="muted">{labels.help}</p>
        <form className="numsearch-form" onSubmit={submit} noValidate>
          <div className="digitrow">
            {digits.map((d, i) => (
              <Fragment key={i}>
                {i === 6 ? <span className="tplus" aria-hidden="true">+</span> : null}
                <input
                  ref={(el) => {
                    boxes.current[i] = el;
                  }}
                  className={`digitbox square${i >= 6 ? " extra" : ""}`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  value={d}
                  aria-label={fill(i >= 6 ? labels.goldenDigit : labels.digit, { n: i >= 6 ? i - 5 : i + 1 })}
                  aria-invalid={error ? true : undefined}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const last = e.target.value.replace(/\D/g, "").slice(-1);
                    setDigits((x) => x.map((old, j) => (j === i ? last : old)));
                    setError(null);
                    if (last !== "") focusBox(i + 1);
                  }}
                  onKeyDown={(e) => onKey(i, e)}
                  onPaste={(e) => onPaste(i, e)}
                />
              </Fragment>
            ))}
          </div>
          <div className="row">
            <button className="btn primary numsearch-go" type="submit" aria-busy={busy}>{labels.button}</button>
            <button className="btn numsearch-add" type="button" onClick={add}>{labels.add}</button>
            <button className="btn numsearch-clear" type="button" onClick={clear}>{labels.clear}</button>
          </div>
          <PeriodPicker labels={labels} span={span} value={range} onChange={change} />
          {error ? <p className="drawfind-error" role="alert">{error}</p> : null}
        </form>
        <div className={`slide${open && result ? " open" : ""}`} aria-live="polite">
          <div className="slide-inner">
            {result ? (
              <div className="numresult stack">
                <div className="tierbar">
                  <ul className="tiercounts">
                    {result.levels.map((x) => (
                      <li key={x.level} className={`tier-${x.level}${x.count === 0 ? " zero" : ""}`}>
                        <span className="muted">{labels.levels[x.level] ?? x.level}</span> <strong>{nf(x.count)}</strong>
                      </li>
                    ))}
                  </ul>
                  <InfoModal title={labels.infoTitle} closeLabel={labels.infoClose}>
                    <p className="numheadline">{headline}</p>
                    <p className="muted basisnote">{fill(labels.basis, { draws: nf(result.draws), pct, expected: round(result.expected) })}</p>
                  </InfoModal>
                </div>
                {rows.length > 0 ? (
                  <>
                    <p className="muted basisnote">{labels.legend}</p>
                    <HitTable key={`hits-${shownNumber}`} rows={rows} perPage={perPage} onPerPage={setPerPage} labels={labels} />
                  </>
                ) : null}
                <p className="notice infonote" role="note"><InfoIcon /><span>{labels.note}</span></p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <aside className="numlist" aria-label={labels.listTitle}>
        <h3>{labels.listTitle}</h3>
        {saved.length === 0 ? (
          <p className="muted">{labels.listEmpty}</p>
        ) : (
          <ul className="numlist-items">
            {saved.map((n) => (
              <li key={n}>
                <button type="button" className="numlist-pick" onClick={() => searchSaved(n)}>{n}</button>
                <button type="button" className="numlist-del" aria-label={fill(labels.remove, { number: n })} onClick={() => setSaved((x) => x.filter((v) => v !== n))}>×</button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </section>
  );
}
