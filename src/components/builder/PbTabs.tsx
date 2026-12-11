"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

/** Tabs widget: one panel at a time, arrow keys move between tabs (WAI-ARIA tabs pattern). */
export function PbTabs({ items }: { items: { title: string; body: ReactNode }[] }) {
  const [open, setOpen] = useState(0);
  const base = useId();
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (open + step + items.length) % items.length;
    setOpen(next);
    document.getElementById(`${base}-t${next}`)?.focus();
  };
  if (items.length === 0) return null;
  return (
    <div className="pb-tabs">
      <div className="tabs" role="tablist">
        {items.map((it, i) => (
          <button key={i} id={`${base}-t${i}`} type="button" role="tab" aria-selected={i === open} aria-controls={`${base}-p${i}`} tabIndex={i === open ? 0 : -1} onClick={() => setOpen(i)} onKeyDown={move}>
            {it.title}
          </button>
        ))}
      </div>
      {items.map((it, i) => (
        <div key={i} id={`${base}-p${i}`} role="tabpanel" aria-labelledby={`${base}-t${i}`} hidden={i !== open} className="pb-text">
          {it.body}
        </div>
      ))}
    </div>
  );
}
