import type { ReactNode } from "react";
import { FILL_NUM_EVENT, PickNumber } from "@/components/PickNumber";

type Block = { label: string; values: string[] };
type Props = {
  title: string;
  heading: string;
  /** Large numbers shown across the top, three to a row. */
  top: Block[];
  /** Smaller groups below, two to a row. */
  groups: Block[];
  children?: ReactNode;
};

/** A TOTO or Thailand draw in the same card style as a 4D draw. Every number can be clicked to fill the search boxes. */
export function GameResultBox({ title, heading, top, groups, children }: Props) {
  const rows: Block[][] = [];
  for (let i = 0; i < groups.length; i += 2) rows.push(groups.slice(i, i + 2));
  return (
    <section className="drawbox" aria-label={`${title}, ${heading}`}>
      <header className="drawbox-head">
        <strong>{title}</strong>
        <span className="muted">{heading}</span>
      </header>
      <div className="prizes3">
        {top.map((p) => (
          <div className="prize" key={p.label}>
            <span className="prizelabel">{p.label}</span>
            {p.values.map((v, i) => <PickNumber key={`${v}-${i}`} value={v} event={FILL_NUM_EVENT} className="prizenum" />)}
          </div>
        ))}
      </div>
      {rows.map((row, r) => (
        <div className="prizes2" key={r}>
          {row.map((g) => (
            <div className="prizegroup" key={g.label}>
              <span className="prizelabel">{g.label}</span>
              <ul className="numgrid">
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
