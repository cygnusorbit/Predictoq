"use client";

import { useEffect, useRef, useState } from "react";
import { HitTable, PER_PAGE_CHOICES, type Ball, type HitRow } from "@/components/HitTable";
import { InfoModal } from "@/components/InfoModal";
import { PeriodPicker, startRange, type Period, type PeriodLabels, type Span } from "@/components/PeriodPicker";
import { FILL_NUM_EVENT } from "@/components/PickNumber";
import { InfoIcon } from "@/components/Icons";
import { formatDrawDate } from "@/lib/lottery/view";

type Game = "sg_toto" | "my_magnum_life" | "th_glo";
type Hit = { drawKey: string; drawDate: string; tier: string; value: string; archive?: boolean };
type PartialRow = { drawKey: string; drawDate: string; matched: number; value: string };
type GroupRow = { drawKey: string; drawDate: string; group: number; value: string; additional: string };
type Found = { number: string; count: number; draws: number; expected: number; perDraw?: number; extra?: string | null; hits: Hit[]; partial?: PartialRow[]; groups?: GroupRow[] };
type Labels = {
  title: string; help: string; box: string; button: string; clear: string; incomplete: string; failed: string;
  found: string; foundOne: string; none: string; basis: string; note: string; emptyNote: string;
  colDraw: string; colDate: string; colNumber: string; colPrize: string;
  range: string; perPage: string; prev: string; next: string; pageOf: string; pagination: string;
  tiers: Record<string, string>;
  /** Label added to the date of a third-party archive draw. */
  archive?: string;
};
/** Extras for the TOTO search only: the 4D-style period bar, My numbers list and info modal. */
type TotoExtra = PeriodLabels & {
  span: Span; add: string; listTitle: string; listEmpty: string; remove: string; duplicate: string;
  periodBad: string; infoTitle: string; infoClose: string; partialTitle: string; partialChip: string; groupName: string; groupTitle: string; extraLabel: string;
};
/** How a numbers game is drawn: `pick` numbers from 1 to `of`, plus `bonus` more. TOTO (6 of 49, one additional) when left out. */
type Rule = { pick: number; of: number; bonus: number };
type Props = { game: Game; drawHref: string; labels: Labels; toto?: TotoExtra; rule?: Rule };

/** TOTO keeps the original key, so lists saved before Magnum Life was added stay. Every other game has its own list. */
const storeKeyFor = (game: Game): string => (game === "sg_toto" ? "predictoq.toto.numbers" : `predictoq.${game}.numbers`);
const MAX_SAVED = 30;
const EMPTY_PERIOD: Period = { fm: "01", fy: "2000", tm: "12", ty: "2000" };

const fill = (template: string, vars: Record<string, string | number>): string =>
  Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), template);
const nf = (n: number): string => n.toLocaleString("en-US");
const round = (n: number): string => (n >= 10 ? n.toFixed(0) : n.toFixed(1));

/** Number search for TOTO (1 to 6 numbers from 1 to 49) and Thailand (2, 3 or 6 digits). */
/** A saved set such as "12 14 20 + 40" drawn as small boxes on one line, the additional number in a circle. */
function SavedTiles({ value }: { value: string }) {
  const [main = "", extra] = value.split(" + ");
  return (
    <span className="savedtiles" aria-hidden="true">
      {main.split(" ").map((v, i) => <span key={`${v}-${i}`} className="stile">{v}</span>)}
      {extra ? (
        <>
          <span className="tplus">+</span>
          <span className="stile extra">{extra}</span>
        </>
      ) : null}
    </span>
  );
}

export function NumberSearch({ game, drawHref, labels, toto: extra, rule }: Props) {
  const toto = game !== "th_glo";
  const mirror = toto && extra !== undefined;
  const pick = rule?.pick ?? 6;
  const highest = rule?.of ?? 49;
  const hasExtra = (rule?.bonus ?? 1) === 1;
  const storeKey = storeKeyFor(game);
  const [boxes, setBoxes] = useState<string[]>(Array(pick).fill(""));
  const [extraBox, setExtraBox] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [perPage, setPerPage] = useState<number>(PER_PAGE_CHOICES[0]);
  const [picked, setPicked] = useState<number | null>(null);
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const boxesNow = useRef<string[]>([]);
  boxesNow.current = boxes;
  const [range, setRange] = useState<Period>(() => (extra ? startRange(extra.span) : EMPTY_PERIOD));
  const [saved, setSaved] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);

  // My numbers live in this browser only. Storage can be blocked, so every access is guarded.
  useEffect(() => {
    if (!mirror) return;
    try {
      const raw = window.localStorage.getItem(storeKey);
      const list: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) setSaved(Array.from(new Set(list.filter((x): x is string => typeof x === "string" && new RegExp(`^\\d{2}( \\d{2}){0,${pick - 1}}( \\+ \\d{2})?$`).test(x)))).slice(0, MAX_SAVED));
    } catch {
      // keep the empty list
    }
    setLoaded(true);
  }, [mirror, storeKey, pick]);
  useEffect(() => {
    if (!mirror || !loaded) return;
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(saved));
    } catch {
      // the list still works for this visit
    }
  }, [saved, loaded, mirror, storeKey]);

  useEffect(() => {
    const onFill = (e: Event) => {
      const v = String((e as CustomEvent<string>).detail ?? "");
      if (toto) {
        const cur = boxesNow.current;
        if (cur.some((b) => b !== "" && Number(b) === Number(v))) return;
        const at = cur.findIndex((b) => b === "");
        if (at !== -1) {
          setBoxes((now) => now.map((b, j) => (j === at ? v : b)));
        } else if (mirror && hasExtra) {
          setExtraBox(String(Number(v)));
        } else {
          return;
        }
      } else {
        const digits = v.replace(/\D/g, "").slice(0, 6);
        setBoxes(Array.from({ length: 6 }, (_, i) => digits[i] ?? ""));
      }
      setError(null);
    };
    window.addEventListener(FILL_NUM_EVENT, onFill);
    return () => window.removeEventListener(FILL_NUM_EVENT, onFill);
  }, [toto, mirror, hasExtra]);

  const set = (i: number, raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, toto ? 2 : 1);
    setBoxes((cur) => cur.map((b, j) => (j === i ? v : b)));
    setError(null);
    if (v.length === (toto ? 2 : 1) && i < (mirror && hasExtra ? pick : pick - 1)) refs.current[i + 1]?.focus();
  };

  const query = (): string | null => {
    const filled = boxes.filter((b) => b !== "");
    if (toto) {
      const nums = filled.map((b) => Number(b));
      if (nums.length < 1 || nums.some((n) => n < 1 || n > highest) || new Set(nums).size !== nums.length) return null;
      return nums.map((n) => String(n).padStart(2, "0")).join(",");
    }
    const joined = boxes.join("");
    return /^\d+$/.test(joined) && [2, 3, 6].includes(joined.length) && boxes.slice(0, joined.length).every((b) => b !== "") ? joined : null;
  };

  /** The optional additional number: "" when empty, null when it is not a different number from 1 to 49. */
  const queryExtra = (): string | null => {
    if (extraBox === "") return "";
    const n = Number(extraBox);
    const main = boxes.filter((b) => b !== "").map(Number);
    if (n < 1 || n > highest || main.includes(n)) return null;
    return String(n).padStart(2, "0");
  };

  const run = async (n: string, p: Period = range, x = "") => {
    setError(null);
    if (mirror && `${p.fy}-${p.fm}` > `${p.ty}-${p.tm}`) { setError(extra.periodBad); return; }
    setBusy(true);
    const mine = ++latest.current;
    const when = mirror ? `&from=${p.fy}-${p.fm}&to=${p.ty}-${p.tm}${x ? `&x=${x}` : ""}` : "";
    try {
      const res = await fetch(`/api/lottery/number-search?game=${game}&n=${encodeURIComponent(n)}${when}`, { cache: "no-store" });
      if (!res.ok) throw new Error("bad");
      const data = (await res.json()) as Found;
      if (mine === latest.current) { setResult(data); setPicked(null); }
    } catch {
      if (mine === latest.current) setError(labels.failed);
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = query();
    const x = mirror ? queryExtra() : "";
    if (n === null || x === null) { setError(labels.incomplete); return; }
    void run(n, range, x);
  };

  const clear = () => { setBoxes(Array(pick).fill("")); setExtraBox(""); setResult(null); setError(null); refs.current[0]?.focus(); };

  // Changing the period updates an open result straight away.
  const change = (patch: Partial<Period>) => {
    const next = { ...range, ...patch };
    setRange(next);
    if (result) void run(result.number.split(" ").join(","), next, result.extra ?? "");
  };
  const add = () => {
    const n = query();
    if (n === null || !extra) { setError(labels.incomplete); return; }
    const x = queryExtra();
    if (x === null) { setError(labels.incomplete); return; }
    const key = n.split(",").sort().join(" ") + (x ? ` + ${x}` : "");
    if (saved.includes(key)) { setError(fill(extra.duplicate, { number: key })); return; }
    setError(null);
    setSaved((s) => [key, ...s].slice(0, MAX_SAVED));
    setBoxes(Array(pick).fill(""));
    setExtraBox("");
    refs.current[0]?.focus();
  };
  const searchSaved = (key: string) => {
    const [main = "", x = ""] = key.split(" + ");
    setBoxes(Array.from({ length: pick }, (_, i) => main.split(" ")[i] ?? ""));
    setExtraBox(x);
    void run(main.split(" ").join(","), range, x);
  };

  // One box per drawn number; the numbers you searched are highlighted, the additional number is a circle.
  const chosen = result ? result.number.split(" ") : [];
  const numberBalls = (nums: string[], extraNumber?: string): Ball[] => [
    ...nums.map((v) => ({ v, hit: chosen.includes(v) })),
    ...(extraNumber ? [{ v: extraNumber, hit: result?.extra ? extraNumber === result.extra : chosen.includes(extraNumber), extra: true }] : []),
  ];
  const rows: HitRow[] = (result?.hits ?? []).map((h, i) => ({
    key: `${h.drawKey}-${h.tier}-${i}`,
    draw: h.drawKey,
    date: h.archive && labels.archive ? `${formatDrawDate(h.drawDate)} · ${labels.archive}` : formatDrawDate(h.drawDate),
    number: h.value,
    balls: toto ? numberBalls(h.value.split(" ")) : undefined,
    prize: labels.tiers[h.tier] ?? h.tier,
    tier: h.tier,
    href: `${drawHref}?draw=${encodeURIComponent(h.drawKey)}`,
    numberClass: "hitnum",
  }));
  const partial = result?.partial ?? [];
  const total = result?.count ?? 0;
  const levels = Array.from({ length: Math.max(0, total - 2) }, (_, i) => total - 1 - i);
  const partialRows: HitRow[] = partial
    .filter((p) => picked === null || p.matched === picked)
    .map((p) => ({
      key: `${p.drawKey}-${p.matched}`,
      draw: p.drawKey,
      date: formatDrawDate(p.drawDate),
      number: p.value,
      balls: numberBalls(p.value.split(" ")),
      prize: mirror ? fill(extra.partialChip, { matched: p.matched, total }) : "",
      tier: "partial",
      href: `${drawHref}?draw=${encodeURIComponent(p.drawKey)}`,
      numberClass: "hitnum order",
    }));
  const grouped = mirror && game === "sg_toto" && result?.count === 6 && result.groups !== undefined;
  const groupList = result?.groups ?? [];
  const groupRank = (g: number): string => (g === 1 ? "first" : g === 2 ? "second" : g === 3 ? "third" : "group");
  const groupRows: HitRow[] = groupList
    .filter((g) => picked === null || g.group === picked)
    .map((g) => ({
      key: `${g.drawKey}-${g.group}`,
      draw: g.drawKey,
      date: formatDrawDate(g.drawDate),
      number: `${g.value} + ${g.additional}`,
      balls: numberBalls(g.value.split(" "), g.additional),
      prize: mirror ? fill(extra.groupName, { n: g.group }) : "",
      tier: groupRank(g.group),
      href: `${drawHref}?draw=${encodeURIComponent(g.drawKey)}`,
      numberClass: "hitnum",
    }));
  const head = result
    ? fill(result.hits.length === 0 ? labels.none : result.hits.length === 1 ? labels.foundOne : labels.found, {
        number: result.number, count: nf(result.hits.length), draws: nf(result.draws), expected: round(result.expected),
      })
    : "";

  return (
    <section className={mirror ? "panel numsearch totosearch" : "panel numsearch"}>
      <div className="numsearch-main">
        <h2>{labels.title}</h2>
        <p className="muted">{labels.help}</p>
        <form className="numsearch-form" onSubmit={submit} noValidate>
          <div className="digitrow">
            {boxes.map((b, i) => (
              <input
                key={i}
                ref={(el) => { refs.current[i] = el; }}
                className={toto ? "digitbox square" : "digitbox"}
                inputMode="numeric"
                autoComplete="off"
                maxLength={toto ? 2 : 1}
                value={b}
                aria-label={fill(labels.box, { n: i + 1 })}
                aria-invalid={error !== null}
                onChange={(e) => set(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Backspace" && b === "" && i > 0) refs.current[i - 1]?.focus(); }}
              />
            ))}
            {mirror && hasExtra ? (
              <>
                <span className="tplus" aria-hidden="true">+</span>
                <input
                  ref={(el) => { refs.current[pick] = el; }}
                  className="digitbox square extra"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={2}
                  value={extraBox}
                  aria-label={extra.extraLabel}
                  title={extra.extraLabel}
                  aria-invalid={error !== null && extraBox !== "" && queryExtra() === null}
                  onChange={(e) => { setExtraBox(e.target.value.replace(/\D/g, "").slice(0, 2)); setError(null); }}
                  onKeyDown={(e) => { if (e.key === "Backspace" && extraBox === "") refs.current[pick - 1]?.focus(); }}
                />
              </>
            ) : null}
          </div>
          {mirror ? (
            <>
              <div className="row">
                <button type="submit" className="btn primary numsearch-go" disabled={busy}>{labels.button}</button>
                <button type="button" className="btn numsearch-add" onClick={add}>{extra.add}</button>
                <button type="button" className="btn" onClick={clear}>{labels.clear}</button>
              </div>
              <PeriodPicker labels={extra} span={extra.span} value={range} onChange={change} />
            </>
          ) : (
            <div className="row">
              <button type="submit" className="btn primary numsearch-go" disabled={busy}>{labels.button}</button>
              <button type="button" className="btn" onClick={clear}>{labels.clear}</button>
            </div>
          )}
          {error ? <p className="drawfind-error" role="alert">{error}</p> : null}
        </form>
      {result ? (
        <div className="slide numresult">
          {mirror ? (
            <div className="tierbar">
              {grouped ? (
                <ul className="tiercounts" aria-label={extra.groupTitle}>
                  {[1, 2, 3, 4, 5, 6, 7].map((g) => {
                    const count = groupList.filter((x) => x.group === g).length;
                    return (
                      <li key={g} className={`tier-${groupRank(g)}${count === 0 ? " zero" : ""}${picked === g ? " sel" : ""}`}>
                        <button type="button" className="chipbtn" aria-pressed={picked === g} disabled={count === 0} onClick={() => setPicked((p) => (p === g ? null : g))}>
                          <span className="muted">{fill(extra.groupName, { n: g })}</span> <strong>{nf(count)}</strong>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <ul className="tiercounts">
                  <li className={`tier-main${result.hits.length === 0 ? " zero" : ""}`}>
                    <span className="muted">{labels.tiers.main}</span> <strong>{nf(result.hits.length)}</strong>
                  </li>
                </ul>
              )}
              <InfoModal title={extra.infoTitle} closeLabel={extra.infoClose}>
                <p className="numheadline">{head}</p>
                <p className="muted basisnote">{fill(labels.basis, { draws: nf(result.draws), perDraw: result.perDraw ?? 0, expected: round(result.expected) })}</p>
              </InfoModal>
            </div>
          ) : (
            <>
              <p><strong>{head}</strong></p>
              <p className="muted basisnote">{fill(labels.basis, { draws: nf(result.draws), perDraw: result.perDraw ?? 0, expected: round(result.expected) })}</p>
            </>
          )}
          {grouped && groupRows.length > 0 ? (
            <HitTable
              key={`groups-${result.number}-${picked ?? "all"}`}
              rows={groupRows}
              perPage={perPage}
              onPerPage={setPerPage}
              labels={{ colDraw: labels.colDraw, colDate: labels.colDate, colNumber: labels.colNumber, colPrize: labels.colPrize, range: labels.range, perPage: labels.perPage, prev: labels.prev, next: labels.next, pageOf: labels.pageOf, pagination: labels.pagination }}
            />
          ) : null}
          {!grouped && rows.length > 0 ? (
            <HitTable
              rows={rows}
              perPage={perPage}
              onPerPage={setPerPage}
              labels={{ colDraw: labels.colDraw, colDate: labels.colDate, colNumber: labels.colNumber, colPrize: labels.colPrize, range: labels.range, perPage: labels.perPage, prev: labels.prev, next: labels.next, pageOf: labels.pageOf, pagination: labels.pagination }}
            />
          ) : null}
          {mirror && !grouped && levels.length > 0 ? (
            <section className="orderbox stack" aria-label={extra.partialTitle}>
              <h3 className="h2">{extra.partialTitle}</h3>
              <ul className="tiercounts">
                {levels.map((m) => {
                  const count = partial.filter((p) => p.matched === m).length;
                  return (
                    <li key={m} className={`${count === 0 ? "zero" : ""}${picked === m ? " sel" : ""}`.trim() || undefined}>
                      <button type="button" className="chipbtn" aria-pressed={picked === m} disabled={count === 0} onClick={() => setPicked((p) => (p === m ? null : m))}>
                        <span className="muted">{fill(extra.partialChip, { matched: m, total })}</span> <strong>{nf(count)}</strong>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {partialRows.length > 0 ? (
                <HitTable
                  key={`partial-${result.number}-${picked ?? "all"}`}
                  rows={partialRows}
                  perPage={perPage}
                  onPerPage={setPerPage}
                  labels={{ colDraw: labels.colDraw, colDate: labels.colDate, colNumber: labels.colNumber, colPrize: labels.colPrize, range: labels.range, perPage: labels.perPage, prev: labels.prev, next: labels.next, pageOf: labels.pageOf, pagination: labels.pagination }}
                />
              ) : null}
            </section>
          ) : null}
          <p className="notice infonote" role="note"><InfoIcon /><span>{(grouped ? groupRows.length === 0 : result.hits.length === 0 && !result.partial?.length) ? labels.emptyNote : labels.note}</span></p>
        </div>
      ) : null}
      </div>
      {mirror ? (
        <aside className="numlist" aria-label={extra.listTitle}>
          <h3>{extra.listTitle}</h3>
          {saved.length === 0 ? (
            <p className="muted">{extra.listEmpty}</p>
          ) : (
            <ul className="numlist-items">
              {saved.map((n) => (
                <li key={n}>
                  <button type="button" className="numlist-pick" aria-label={n} onClick={() => searchSaved(n)}>
                    <SavedTiles value={n} />
                  </button>
                  <button type="button" className="numlist-del" aria-label={fill(extra.remove, { number: n })} onClick={() => setSaved((x) => x.filter((v) => v !== n))}>×</button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      ) : null}
    </section>
  );
}
