"use client";

export type Span = { minYear: number; maxYear: number; from: string; to: string; months: string[] };
export type Period = { fm: string; fy: string; tm: string; ty: string };
export type PeriodLabels = { period: string; periodTo: string; fromMonth: string; fromYear: string; toMonth: string; toYear: string };
type Choice = { value: string; text: string };

const pad = (n: number): string => String(n).padStart(2, "0");

/** First period shown: the default from the page, kept inside the years that have draws. */
export const startRange = (s: Span): Period => {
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

/** [ month ][ year ] to [ month ][ year ], the same joined bars as the 4D search. */
export function PeriodPicker({ labels, span, value, onChange }: { labels: PeriodLabels; span: Span; value: Period; onChange: (patch: Partial<Period>) => void }) {
  const months: Choice[] = span.months.map((text, i) => ({ value: pad(i + 1), text }));
  const years: Choice[] = Array.from({ length: Math.max(1, span.maxYear - span.minYear + 1) }, (_, i) => {
    const y = String(span.maxYear - i);
    return { value: y, text: y };
  });
  return (
    <div className="periodrow" role="group" aria-label={labels.period}>
      <span className="periodlabel">{labels.period}</span>
      <div className="periodbar">
        <span className="pairbar">
          <PickCell label={labels.fromMonth} value={value.fm} options={months} onChange={(v) => onChange({ fm: v })} />
          <PickCell label={labels.fromYear} value={value.fy} options={years} onChange={(v) => onChange({ fy: v })} />
        </span>
        <span className="periodto">{labels.periodTo}</span>
        <span className="pairbar">
          <PickCell label={labels.toMonth} value={value.tm} options={months} onChange={(v) => onChange({ tm: v })} />
          <PickCell label={labels.toYear} value={value.ty} options={years} onChange={(v) => onChange({ ty: v })} />
        </span>
      </div>
    </div>
  );
}
