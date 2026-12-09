"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { pageWindow } from "@/lib/lottery/view";

export const PER_PAGE_CHOICES = [25, 50, 100] as const;

export type Ball = { v: string; hit: boolean; extra?: boolean };

export type HitRow = {
  key: string;
  draw: string;
  date: string;
  number: string;
  prize: string;
  tier: string;
  href: string;
  numberClass: string;
  /** When set, the number cell shows one box per number instead of a single tile. */
  balls?: Ball[];
  rowClass?: string;
};
type Labels = {
  colDraw: string;
  colDate: string;
  colNumber: string;
  colPrize: string;
  range: string;
  perPage: string;
  prev: string;
  next: string;
  pageOf: string;
  pagination: string;
};
type Props = { rows: HitRow[]; perPage: number; onPerPage: (n: number) => void; labels: Labels };

const nf = (n: number): string => n.toLocaleString("en-US");
const fill = (template: string, vars: Record<string, string | number>): string =>
  Object.entries(vars).reduce((out, [k, v]) => out.split(`{${k}}`).join(String(v)), template);

/** Result table with a range line, a one-row pager and a joined 25 / 50 / 100 rows-per-page bar. */
export function HitTable({ rows, perPage, onPerPage, labels }: Props) {
  const [requested, setRequested] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const page = Math.min(requested, pages);
  const start = (page - 1) * perPage;
  const shown = rows.slice(start, start + perPage);
  const go = (p: number) => setRequested(Math.min(Math.max(1, p), pages));
  // Keep the first visible row on screen when the page size changes.
  const resize = (n: number) => {
    setRequested(Math.floor(start / n) + 1);
    onPerPage(n);
  };

  return (
    <div className="hitset">
      <div className="tablewrap">
        <table className="table">
          <thead>
            <tr>
              <th>{labels.colDraw}</th>
              <th>{labels.colDate}</th>
              <th>{labels.colNumber}</th>
              <th>{labels.colPrize}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.key} className={r.rowClass}>
                <td><Link href={r.href}>{r.draw}</Link></td>
                <td>{r.date}</td>
                <td>
                  {r.balls ? (
                    <span className="tboxes" role="img" aria-label={r.number}>
                      {r.balls.map((b, i) => (
                        <Fragment key={i}>
                          {b.extra ? <span aria-hidden="true" className="tplus">+</span> : null}
                          <span aria-hidden="true" className={`tbox${b.hit ? " hit" : ""}${b.extra ? " extra" : ""}`}>{b.v}</span>
                        </Fragment>
                      ))}
                    </span>
                  ) : (
                    <span className={r.numberClass}>{r.number}</span>
                  )}
                </td>
                <td><span className={`prizetag tier-${r.tier}`}>{r.prize}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="hitfoot">
          <span className="muted hitrange">{fill(labels.range, { from: nf(start + 1), to: nf(start + shown.length), count: nf(rows.length) })}</span>
          {pages > 1 ? (
            <nav className="pager" aria-label={labels.pagination}>
              <button type="button" className={`pagerbtn${page <= 1 ? " off" : ""}`} disabled={page <= 1} aria-label={labels.prev} onClick={() => go(page - 1)}>‹</button>
              <span className="pagerpages">
                {pageWindow(page, pages).map((it, i) =>
                  it === null ? (
                    <span key={`gap-${i}`} className="pagergap" aria-hidden="true">…</span>
                  ) : it === page ? (
                    <span key={it} className="pagerbtn on" aria-current="page">{it}</span>
                  ) : (
                    <button key={it} type="button" className="pagerbtn" onClick={() => go(it)}>{it}</button>
                  ),
                )}
              </span>
              <span className="pagercount muted">{fill(labels.pageOf, { page, pages })}</span>
              <button type="button" className={`pagerbtn${page >= pages ? " off" : ""}`} disabled={page >= pages} aria-label={labels.next} onClick={() => go(page + 1)}>›</button>
            </nav>
          ) : null}
          {rows.length > PER_PAGE_CHOICES[0] ? (
          <div className="perpage" role="group" aria-label={labels.perPage}>
            <span className="perpage-label">{labels.perPage}</span>
            <div className="segbar">
              {PER_PAGE_CHOICES.map((n) => (
                <button key={n} type="button" className="segbtn" aria-pressed={n === perPage} onClick={() => resize(n)}>{n}</button>
              ))}
            </div>
          </div>
          ) : null}
        </div>
    </div>
  );
}
