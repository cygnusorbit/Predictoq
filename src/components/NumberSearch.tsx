"use client";

import { useEffect, useRef, useState } from "react";
import { HitTable, PER_PAGE_CHOICES, type HitRow } from "@/components/HitTable";
import { FILL_NUM_EVENT } from "@/components/PickNumber";
import { formatDrawDate } from "@/lib/lottery/view";

type Game = "sg_toto" | "th_glo";
type Hit = { drawKey: string; drawDate: string; tier: string; value: string };
type Found = { number: string; count: number; draws: number; expected: number; perDraw?: number; hits: Hit[] };
type Labels = {
  title: string; help: string; box: string; button: string; clear: string; incomplete: string; failed: string;
  found: string; foundOne: string; none: string; basis: string; note: string;
  colDraw: string; colDate: string; colNumber: string; colPrize: string;
  range: string; perPage: string; prev: string; next: string; pageOf: string; pagination: string;
  tiers: Record<string, string>;
};
type Props = { game: Game; drawHref: string; labels: Labels };

const fill = (template: string, vars: Record<string, string | number>): string =>
  Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), template);
const nf = (n: number): string => n.toLocaleString("en-US");
const round = (n: number): string => (n >= 10 ? n.toFixed(0) : n.toFixed(1));

/** Number search for TOTO (1 to 6 numbers from 1 to 49) and Thailand (2, 3 or 6 digits). */
export function NumberSearch({ game, drawHref, labels }: Props) {
  const toto = game === "sg_toto";
  const [boxes, setBoxes] = useState<string[]>(Array(6).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [perPage, setPerPage] = useState<number>(PER_PAGE_CHOICES[0]);
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const onFill = (e: Event) => {
      const v = String((e as CustomEvent<string>).detail ?? "");
      if (toto) {
        setBoxes((cur) => {
          if (cur.includes(v)) return cur;
          const at = cur.findIndex((b) => b === "");
          if (at === -1) return cur;
          const next = [...cur];
          next[at] = v;
          return next;
        });
      } else {
        const digits = v.replace(/\D/g, "").slice(0, 6);
        setBoxes(Array.from({ length: 6 }, (_, i) => digits[i] ?? ""));
      }
      setError(null);
      refs.current[0]?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener(FILL_NUM_EVENT, onFill);
    return () => window.removeEventListener(FILL_NUM_EVENT, onFill);
  }, [toto]);

  const set = (i: number, raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, toto ? 2 : 1);
    setBoxes((cur) => cur.map((b, j) => (j === i ? v : b)));
    setError(null);
    if (v.length === (toto ? 2 : 1) && i < 5) refs.current[i + 1]?.focus();
  };

  const query = (): string | null => {
    const filled = boxes.filter((b) => b !== "");
    if (toto) {
      const nums = filled.map((b) => Number(b));
      if (nums.length < 1 || nums.some((n) => n < 1 || n > 49) || new Set(nums).size !== nums.length) return null;
      return nums.map((n) => String(n).padStart(2, "0")).join(",");
    }
    const joined = boxes.join("");
    return /^\d+$/.test(joined) && [2, 3, 6].includes(joined.length) && boxes.slice(0, joined.length).every((b) => b !== "") ? joined : null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = query();
    if (n === null) { setError(labels.incomplete); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lottery/number-search?game=${game}&n=${encodeURIComponent(n)}`);
      if (!res.ok) throw new Error("bad");
      setResult((await res.json()) as Found);
    } catch {
      setError(labels.failed);
    } finally {
      setBusy(false);
    }
  };

  const clear = () => { setBoxes(Array(6).fill("")); setResult(null); setError(null); };

  const rows: HitRow[] = (result?.hits ?? []).map((h, i) => ({
    key: `${h.drawKey}-${h.tier}-${i}`,
    draw: h.drawKey,
    date: formatDrawDate(h.drawDate),
    number: h.value,
    prize: labels.tiers[h.tier] ?? h.tier,
    href: `${drawHref}?draw=${encodeURIComponent(h.drawKey)}`,
    numberClass: "hitnum",
  }));
  const head = result
    ? fill(result.hits.length === 0 ? labels.none : result.hits.length === 1 ? labels.foundOne : labels.found, {
        number: result.number, count: nf(result.hits.length), draws: nf(result.draws), expected: round(result.expected),
      })
    : "";

  return (
    <section className="panel numsearch">
      <div className="numsearch-main">
        <h2>{labels.title}</h2>
        <p className="muted">{labels.help}</p>
        <form className="numsearch-form" onSubmit={submit} noValidate>
          <div className="digitrow">
            {boxes.map((b, i) => (
              <input
                key={i}
                ref={(el) => { refs.current[i] = el; }}
                className="digitbox"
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
          </div>
          <div className="row">
            <button type="submit" className="btn primary numsearch-go" disabled={busy}>{labels.button}</button>
            <button type="button" className="btn" onClick={clear}>{labels.clear}</button>
          </div>
          {error ? <p className="drawfind-error" role="alert">{error}</p> : null}
        </form>
      </div>
      {result ? (
        <div className="slide numresult">
          <p><strong>{head}</strong></p>
          <p className="muted basisnote">{fill(labels.basis, { draws: nf(result.draws), perDraw: result.perDraw ?? 0, expected: round(result.expected) })}</p>
          {rows.length > 0 ? (
            <HitTable
              rows={rows}
              perPage={perPage}
              onPerPage={setPerPage}
              labels={{ colDraw: labels.colDraw, colDate: labels.colDate, colNumber: labels.colNumber, colPrize: labels.colPrize, range: labels.range, perPage: labels.perPage, prev: labels.prev, next: labels.next, pageOf: labels.pageOf, pagination: labels.pagination }}
            />
          ) : null}
          <p className="muted">{labels.note}</p>
        </div>
      ) : null}
    </section>
  );
}
