"use client";

import { useRef, type ReactNode } from "react";

/**
 * Round info button that opens a modal with the given content.
 * Uses the native dialog element, so Esc closes it and focus stays inside while it is open.
 * A click on the dimmed area outside the box closes it too.
 */
export function InfoModal({ title, closeLabel, children }: { title: string; closeLabel: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="infobtn" aria-label={title} title={title} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {/* Font Awesome Free 6.7.2, "circle-info" (solid). Icons: CC BY 4.0, https://fontawesome.com/license/free */}
        <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true" focusable="false">
          <path d="M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336l24 0 0-64-24 0c-13.3 0-24-10.7-24-24s10.7-24 24-24l48 0c13.3 0 24 10.7 24 24l0 88 8 0c13.3 0 24 10.7 24 24s-10.7 24-24 24l-80 0c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        className="infodialog"
        aria-label={title}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="infodialog-head">
          <h3>{title}</h3>
          <button type="button" className="infoclose" aria-label={closeLabel} onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        <div className="infodialog-body stack">{children}</div>
      </dialog>
    </>
  );
}
