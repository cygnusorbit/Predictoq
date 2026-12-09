"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Choice = { value: string; text: string };
type Props = {
  action: string;
  draw: string;
  /** "" = the default view, "all" = every draw, or a four-digit year. */
  year: string;
  month: string;
  /** Months in the default view; 0 means the default is every draw. */
  recentMonths: number;
  minYear: number;
  maxYear: number;
  months: string[];
  labels: { year: string; month: string; allYears: string; allMonths: string; go: string; recent: string };
};

const isYear = (v: string): boolean => /^\d{4}$/.test(v);

/** One native select with its own chevron, so the arrow keeps clear of the edge in every browser. */
function Pick({ name, label, value, options, onChange }: { name: string; label: string; value: string; options: Choice[]; onChange: (v: string) => void }) {
  return (
    <span className="pickcell">
      <select name={name} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.text}</option>
        ))}
      </select>
    </span>
  );
}

/**
 * Month and year filter for the draw history, shown as one joined bar.
 * The year select starts on "Last N months" (the admin setting), with "All years" for everything.
 * The choice lives in the page address, so paging keeps it. Without JavaScript the Go button submits a plain form.
 * A month picked without a year picks the newest year.
 */
export function HistoryFilter({ action, draw, year, month, recentMonths, minYear, maxYear, months, labels }: Props) {
  const router = useRouter();
  const [y, setY] = useState(year);
  const [m, setM] = useState(month);

  const go = (nextYear: string, nextMonth: string) => {
    const q = new URLSearchParams();
    if (draw) q.set("draw", draw);
    if (nextYear === "all") q.set("year", "all");
    else if (isYear(nextYear)) {
      q.set("year", nextYear);
      if (nextMonth) q.set("month", nextMonth);
    }
    const qs = q.toString();
    router.push(`${action}${qs ? `?${qs}` : ""}#history`, { scroll: false });
  };

  const monthOptions: Choice[] = [{ value: "", text: labels.allMonths }, ...months.map((text, i) => ({ value: String(i + 1).padStart(2, "0"), text }))];
  const lead: Choice[] = recentMonths > 0 ? [{ value: "", text: labels.recent }, { value: "all", text: labels.allYears }] : [{ value: "", text: labels.allYears }];
  const yearOptions: Choice[] = [
    ...lead,
    ...Array.from({ length: Math.max(1, maxYear - minYear + 1) }, (_, i) => {
      const v = String(maxYear - i);
      return { value: v, text: v };
    }),
  ];

  return (
    <form
      className="histfilter"
      method="get"
      action={`${action}#history`}
      onSubmit={(e) => {
        e.preventDefault();
        go(y, m);
      }}
    >
      {draw ? <input type="hidden" name="draw" value={draw} /> : null}
      <span className="pairbar">
        <Pick
          name="month"
          label={labels.month}
          value={m}
          options={monthOptions}
          onChange={(v) => {
            const nextYear = !isYear(y) && v !== "" ? String(maxYear) : y;
            setM(v);
            setY(nextYear);
            go(nextYear, v);
          }}
        />
        <Pick
          name="year"
          label={labels.year}
          value={y}
          options={yearOptions}
          onChange={(v) => {
            const nextMonth = isYear(v) ? m : "";
            setY(v);
            setM(nextMonth);
            go(v, nextMonth);
          }}
        />
      </span>
      <noscript>
        <button className="btn" type="submit">{labels.go}</button>
      </noscript>
    </form>
  );
}
