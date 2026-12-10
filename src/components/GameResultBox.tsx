import type { CSSProperties, ReactNode } from "react";
import { FILL_NUM_EVENT, PickNumber } from "@/components/PickNumber";

type Block = { label: string; values: string[]; /** Draw the numbers as circles (TOTO's additional number). */ circle?: boolean };
type Props = {
  title: string;
  heading: string;
  /** Large numbers shown across the top, three to a row. */
  top: Block[];
  /** Smaller groups below, two to a row. */
  groups: Block[];
  /** Show the top numbers as one row of tiles in the secondary color (TOTO's six numbers). */
  tiles?: boolean;
  /** With tiles: how many main numbers share the row (6 when left out). */
  columns?: number;
  /** With tiles: the additional number, shown after a + on the same row as a circle the size of a tile. */
  extra?: { value: string; label: string };
  children?: ReactNode;
};

/** A TOTO or Thailand draw in the same card style as a 4D draw. Every number can be clicked to fill the search boxes. */
export function GameResultBox({ title, heading, top, groups, tiles, columns, extra, children }: Props) {
  const rows: Block[][] = [];
  for (let i = 0; i < groups.length; i += 2) rows.push(groups.slice(i, i + 2));
  return (
    <section className="drawbox" aria-label={`${title}, ${heading}`}>
      <header className="drawbox-head">
        <strong>{title}</strong>
        <span className="muted">{heading}</span>
      </header>
      <div className={tiles ? (columns !== undefined && columns > 6 ? "prizes3 tiles dense" : "prizes3 tiles") : "prizes3"} style={tiles && columns !== undefined ? ({ "--cols": columns } as CSSProperties) : undefined}>
        {top.map((p, n) => (
          <div className="prize" key={`${p.label}-${n}`} role={tiles ? "group" : undefined} aria-label={tiles ? p.label : undefined}>
            {tiles ? null : <span className="prizelabel">{p.label}</span>}
            {p.values.map((v, i) => <PickNumber key={`${v}-${i}`} value={v} event={FILL_NUM_EVENT} className="prizenum" />)}
          </div>
        ))}
        {tiles && extra ? (
          <>
            <span className="tplus" aria-hidden="true">+</span>
            <div className="prize extra" role="group" aria-label={extra.label}>
              <PickNumber value={extra.value} event={FILL_NUM_EVENT} className="prizenum" />
            </div>
          </>
        ) : null}
      </div>
      {rows.map((row, r) => (
        <div className="prizes2" key={r}>
          {row.map((g) => (
            <div className="prizegroup" key={g.label}>
              <span className="prizelabel">{g.label}</span>
              <ul className={g.circle ? "numgrid circles" : "numgrid"}>
                {g.values.map((v, i) => <li key={`${v}-${i}`}><PickNumber value={v} event={FILL_NUM_EVENT} /></li>)}
              </ul>
            </div>
          ))}
        </div>
      ))}
      {children}
    </section>
  );
}
