"use client";

import { useState } from "react";

type Props = { main: string[]; additional: string | null; additionalLabel: string; toggleLabel: string };

/** Winning TOTO balls with a Toggle-Slide that shows or hides the additional number. */
export function TotoResult({ main, additional, additionalLabel, toggleLabel }: Props) {
  const [show, setShow] = useState(true);
  return (
    <div className="stack">
      <span className="ballrow" role="img" aria-label={[...main, ...(show && additional ? [additional] : [])].join(" ")}>
        {main.map((v) => (
          <span key={v} className="ball bigball" aria-hidden="true">{v}</span>
        ))}
        {show && additional ? (
          <>
            <span className="muted" aria-hidden="true">+</span>
            <span className="ball bigball plain" aria-hidden="true" title={additionalLabel}>{additional}</span>
          </>
        ) : null}
      </span>
      {additional ? (
        <div className="row">
          <button type="button" role="switch" aria-checked={show} aria-label={toggleLabel} className="toggle" onClick={() => setShow((v) => !v)} />
          <span>{toggleLabel}</span>
        </div>
      ) : null}
    </div>
  );
}
