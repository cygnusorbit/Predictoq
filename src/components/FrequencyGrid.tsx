"use client";

import { FILL_NUM_EVENT } from "@/components/PickNumber";
import type { FreqCell } from "@/lib/lottery/view";

const GLYPH = { above: "▲", below: "▼", near: "·" } as const;

type Props = { cells: FreqCell[]; labels: { above: string; below: string; near: string } };

/** Grid of numbers 1 to 49 with how often each was drawn. The mark is a symbol, so it does not rely on color. Clicking a cell adds that number to the search boxes. */
export function FrequencyGrid({ cells, labels }: Props) {
  return (
    <ul className="heatgrid" aria-label="Number frequency">
      {cells.map((c) => (
        <li key={c.n} className={`heat ${c.mark}`} title={`${c.n}: ${c.count} (${labels[c.mark]})`}>
          <button type="button" className="heatbtn" onClick={() => window.dispatchEvent(new CustomEvent<string>(FILL_NUM_EVENT, { detail: String(c.n) }))}>
            <span className="heatn">{c.n}</span>
            <span className="heatc">{c.count}</span>
            <span className="heatm" aria-label={labels[c.mark]}>{GLYPH[c.mark]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
