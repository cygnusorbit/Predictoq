"use client";

import Link from "next/link";
import { FILL_4D_EVENT } from "@/components/PickNumber";
import { InfoIcon } from "@/components/Icons";
import { HitTable } from "@/components/HitTable";
import { InfoModal } from "@/components/InfoModal";
import { Fragment, useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";

type Labels = {
  title: string;
  help: string;
  digit: string;
  button: string;
  incomplete: string;
  failed: string;
  found: string;
  foundOne: string;
  none: string;
  range: string;
  perPage: string;
  prev: string;
  next: string;
  pageOf: string;
  pagination: string;
  period: string;
  periodTo: string;
  fromMonth: string;
  fromYear: string;
  toMonth: string;
  toYear: string;
  periodBad: string;
  infoTitle: string;
  infoClose: string;
  colDraw: string;
  colDate: string;
  colPrize: string;
  colNumber: string;
  orderTitle: string;
  orderFound: string;
  orderZero: string;
  orderNone: string;
  basis: string;
  odds: string;
  orderBasis: string;
  loser: string;
  winner: string;
  add: string;
  clear: string;
  listTitle: string;
  listEmpty: string;
  remove: string;
  duplicate: string;
  note: string;
  tiers: Record<string, string>;
};
type Result = {
  number: string;
  draws: number;
  prizes: number;
  expected: number;
  total: number;
  tiers: Array<{ tier: string; count: number }>;
  hits: Array<{ drawKey: string; drawDate: string; tier: string }>;
  order: {
    count: number;
    total: number;
    expected: number;
    counts: Array<{ number: string; count: number }>;
    hits: Array<{ drawKey: string; drawDate: string; tier: string; value: string }>;
  };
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

const STORE_KEY = "predictoq.4d.numbers";
/** Singapore 4D keeps the original key, so lists saved before Malaysia was added stay. Every other game has its own list. */
const storeKeyFor = (game: string): string => (game === "sg_4d" ? STORE_KEY : `${STORE_KEY}.${game}`);
const MAX_SAVED = 30;
const nf = (n: number): string => n.toLocaleString("en-US");

type Span = { minYear: number; maxYear: number; from: string; to: string; months: string[] };
type Period = { fm: string; fy: string; tm: string; ty: string };
type Choice = { value: string; text: string };
const pad = (n: number): string => String(n).padStart(2, "0");
/** First period shown: the default from the page, kept inside the years that have draws. */
const startRange = (s: Span): Period => {
  const y = Number(s.from.slice(0, 4));
  const early = y < s.minYear;
  return { fy: String(early ? s.minYear : y), fm: early ? "01" : s.from.slice(5, 7), ty: s.to.slice(0, 4), tm: s.to.slice(5, 7) };
};

/** One native select with its own chevron, so the arrow keeps clear of the edge in every browser. */
function PickCell({ label, value, options, onChange }: { label: string; value: string; options: Choice[]; onChange: (v: string) => void }) {
  return (
    <span className="pickcell">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.text}</option>
        ))}
      </select>
    </span>
  );
}

/** Four big digit boxes and a Search button; the answer slides down underneath. */
export function FourDSearch({ labels, drawHref, span, game }: { labels: Labels; drawHref: string; span: Span; game: string }) {
  const storeKey = storeKeyFor(game);
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [perPage, setPerPage] = useState<number>(25);
  const [range, setRange] = useState<Period>(() => startRange(span));
  const [saved, setSaved] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const latest = useRef(0);

  // The list lives in this browser only. Storage can be blocked, so every access is guarded.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storeKey);
      const list: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) setSaved(Array.from(new Set(list.filter((x): x is string => typeof x === "string" && /^\d{4}$/.test(x)))).slice(0, MAX_SAVED));
    } catch {
      // keep the empty list
    }
    setLoaded(true);
  }, [storeKey]);
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(saved));
    } catch {
      // the list still works for this visit
    }
  }, [saved, loaded, storeKey]);

  // A click on a prize number elsewhere on the page fills the boxes and brings them into view.
  useEffect(() => {
    const onFill = (e: Event) => {
      const number = e instanceof CustomEvent && typeof e.detail === "string" ? e.detail : "";
      if (!/^\d{4}$/.test(number)) return;
      setDigits(number.split(""));
      setError(null);
      const first = boxes.current[0];
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      first?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      boxes.current[3]?.focus({ preventScroll: true });
    };
    window.addEventListener(FILL_4D_EVENT, onFill);
    return () => window.removeEventListener(FILL_4D_EVENT, onFill);
  }, []);

  const focusBox = (i: number) => boxes.current[Math.max(0, Math.min(3, i))]?.focus();
  const put = (start: number, text: string) => {
    const typed = text.replace(/\D/g, "").slice(0, 4 - start).split("");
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
    put(text.replace(/\D/g, "").length >= 4 ? 0 : i, text);
  };

  const run = async (number: string, p: Period = range) => {
    setError(null);
    if (`${p.fy}-${p.fm}` > `${p.ty}-${p.tm}`) {
      setError(labels.periodBad);
      return;
    }
    setBusy(true);
    const mine = ++latest.current;
    try {
      const res = await fetch(`/api/lottery/4d-search?n=${number}&from=${p.fy}-${p.fm}&to=${p.ty}-${p.tm}&game=${game}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as Result;
      if (mine !== latest.current) return;
      setResult(data);
      setPicked(null);
      requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    } catch {
      if (mine === latest.current) setError(labels.failed);
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const number = digits.join("");
    if (!/^\d{4}$/.test(number)) {
      setError(labels.incomplete);
      return;
    }
    void run(number);
  };
  const add = () => {
    const number = digits.join("");
    if (!/^\d{4}$/.test(number)) {
      setError(labels.incomplete);
      return;
    }
    if (saved.includes(number)) {
      setError(fill(labels.duplicate, { number }));
      return;
    }
    setError(null);
    setSaved((s) => [number, ...s].slice(0, MAX_SAVED));
    setDigits(["", "", "", ""]);
    focusBox(0);
  };
  // Changing the period updates an open result straight away.
  const change = (patch: Partial<Period>) => {
    const next = { ...range, ...patch };
    setRange(next);
    if (result) void run(result.number, next);
  };
  const clear = () => {
    setDigits(["", "", "", ""]);
    setError(null);
    focusBox(0);
  };
  const searchSaved = (number: string) => {
    setDigits(number.split(""));
    void run(number);
  };

  const monthOptions: Choice[] = span.months.map((text, i) => ({ value: pad(i + 1), text }));
  const yearOptions: Choice[] = Array.from({ length: Math.max(1, span.maxYear - span.minYear + 1) }, (_, i) => {
    const y = String(span.maxYear - i);
    return { value: y, text: y };
  });
  const headline = result
    ? rich(result.total === 0 ? labels.none : result.total === 1 ? labels.foundOne : labels.found, {
        number: result.number,
        count: nf(result.total),
        draws: nf(result.draws),
        expected: result.expected.toFixed(1),
      })
    : null;

  return (
    <section className="panel numsearch">
      <div className="numsearch-main">
      <h2>{labels.title}</h2>
      <p className="muted">{labels.help}</p>
      <form className="numsearch-form" onSubmit={submit} noValidate>
        <div className="digitrow">
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                boxes.current[i] = el;
              }}
              className="digitbox"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={d}
              aria-label={fill(labels.digit, { n: i + 1 })}
              aria-invalid={error ? true : undefined}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const last = e.target.value.replace(/\D/g, "").slice(-1);
                setDigits((x) => x.map((old, j) => (j === i ? last : old)));
                if (last !== "") focusBox(i + 1);
              }}
              onKeyDown={(e) => onKey(i, e)}
              onPaste={(e) => onPaste(i, e)}
            />
          ))}
          <button className="btn primary numsearch-go" type="submit" aria-busy={busy}>{labels.button}</button>
          <div className="numsearch-side">
            <button className="btn numsearch-add" type="button" onClick={add}>{labels.add}</button>
            <button className="btn numsearch-clear" type="button" onClick={clear}>{labels.clear}</button>
          </div>
        </div>
        <div className="periodrow" role="group" aria-label={labels.period}>
          <span className="periodlabel">{labels.period}</span>
          <div className="periodbar">
            <span className="pairbar">
              <PickCell label={labels.fromMonth} value={range.fm} options={monthOptions} onChange={(v) => change({ fm: v })} />
              <PickCell label={labels.fromYear} value={range.fy} options={yearOptions} onChange={(v) => change({ fy: v })} />
            </span>
            <span className="periodto">{labels.periodTo}</span>
            <span className="pairbar">
              <PickCell label={labels.toMonth} value={range.tm} options={monthOptions} onChange={(v) => change({ tm: v })} />
              <PickCell label={labels.toYear} value={range.ty} options={yearOptions} onChange={(v) => change({ ty: v })} />
            </span>
          </div>
        </div>
        {error ? <p className="drawfind-error" role="alert">{error}</p> : null}
      </form>
      <div className={`slide${open && result ? " open" : ""}`} aria-live="polite">
        <div className="slide-inner">
          {result ? (
            <div className="numresult stack">
              <div className="tierbar">
              <ul className="tiercounts">
                {result.tiers.map((x) => (
                  <li key={x.tier} className={`tier-${x.tier}${x.count === 0 ? " zero" : ""}`}>
                    <span className="muted">{labels.tiers[x.tier] ?? x.tier}</span> <strong>{nf(x.count)}</strong>
                  </li>
                ))}
              </ul>
              <InfoModal title={labels.infoTitle} closeLabel={labels.infoClose}>
              <p className="numheadline">{headline}</p>
              <p className="muted basisnote">{fill(labels.basis, { prizes: nf(result.prizes), draws: nf(result.draws), expected: result.expected.toFixed(1) })}</p>
              {result.draws > 0 && result.prizes > 0 ? (
                <p className="muted basisnote">{fill(labels.odds, { pct: ((result.prizes / result.draws) / 100).toFixed(2), every: nf(Math.round(10000 / (result.prizes / result.draws))) })}</p>
              ) : null}
              </InfoModal>
              </div>
              {result.hits.length > 0 ? (
                <HitTable
                  key={`hits-${result.number}`}
                  rows={result.hits.map((h) => ({
                    key: `${h.drawKey}-${h.tier}`,
                    draw: h.drawKey,
                    date: h.drawDate,
                    number: result.number,
                    prize: labels.tiers[h.tier] ?? h.tier,
                    tier: h.tier,
                    href: `${drawHref}?draw=${encodeURIComponent(h.drawKey)}&hit=${result.number}`,
                    numberClass: "hitnum",
                  }))}
                  perPage={perPage}
                  onPerPage={setPerPage}
                  labels={labels}
                />
              ) : null}
              <section className="orderbox stack" aria-label={labels.orderTitle}>
                <h3 className="h2">{labels.orderTitle}</h3>
                {result.order.count === 0 ? (
                  <p>{labels.orderNone}</p>
                ) : (
                  <>
                    <div className="orderinfo">
                      <InfoModal title={labels.infoTitle} closeLabel={labels.infoClose}>
                    <p className="numheadline">
                      {rich(result.order.total === 0 ? labels.orderZero : labels.orderFound, {
                        orders: nf(result.order.count),
                        count: nf(result.order.total),
                        draws: nf(result.draws),
                        expected: result.order.expected.toFixed(1),
                      })}
                    </p>
                    <p className="muted basisnote">{fill(labels.orderBasis, { prizes: nf(result.prizes), orders: nf(result.order.count), expected: result.order.expected.toFixed(1) })}</p>
                      </InfoModal>
                    </div>
                    {result.order.counts.some((x) => x.count > 0) ? (
                      <div className="wingroup">
                        <strong className="wingroup-label">{labels.winner}</strong>
                        <ul className="tiercounts">
                          {result.order.counts.filter((x) => x.count > 0).map((x) => (
                            <li key={x.number} className={`${x.count === 0 ? "zero" : ""}${picked === x.number ? " sel" : ""}`.trim() || undefined}>
                              <button
                                type="button"
                                className="chipbtn"
                                aria-pressed={picked === x.number}
                                disabled={x.count === 0}
                                onClick={() => setPicked((p) => (p === x.number ? null : x.number))}
                              >
                                <span className="muted">{x.number}</span> <strong>{nf(x.count)}</strong>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {result.order.counts.some((x) => x.count === 0) ? (
                      <div className="zerogroup">
                        <strong className="zerogroup-label">{labels.loser}</strong>
                        <ul className="tiercounts">
                          {result.order.counts.filter((x) => x.count === 0).map((x) => (
                            <li key={x.number} className={`${x.count === 0 ? "zero" : ""}${picked === x.number ? " sel" : ""}`.trim() || undefined}>
                              <button
                                type="button"
                                className="chipbtn"
                                aria-pressed={picked === x.number}
                                disabled={x.count === 0}
                                onClick={() => setPicked((p) => (p === x.number ? null : x.number))}
                              >
                                <span className="muted">{x.number}</span> <strong>{nf(x.count)}</strong>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {result.order.hits.length > 0 ? (
                      <HitTable
                        key={`order-${result.number}-${picked ?? "all"}`}
                        rows={result.order.hits.filter((h) => picked === null || h.value === picked).map((h) => ({
                          key: `${h.drawKey}-${h.value}-${h.tier}`,
                          draw: h.drawKey,
                          date: h.drawDate,
                          number: h.value,
                          prize: labels.tiers[h.tier] ?? h.tier,
                    tier: h.tier,
                          href: `${drawHref}?draw=${encodeURIComponent(h.drawKey)}&hit=${h.value}&ord=1`,
                          numberClass: "hitnum order",
                        }))}
                        perPage={perPage}
                        onPerPage={setPerPage}
                        labels={labels}
                      />
                    ) : null}
                  </>
                )}
              </section>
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
