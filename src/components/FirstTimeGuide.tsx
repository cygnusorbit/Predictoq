"use client";

import { useEffect, useState } from "react";

const KEY = "predictoq.games.guide.dismissed";

type Props = { title: string; text: string; dismiss: string };

/**
 * A short welcome for a member who has no picks yet. "Got it" hides it for good on this browser
 * (light per-viewer convenience, so every storage call is guarded). Nothing is drawn until the browser has been asked,
 * so a returning member never sees it flash.
 */
export function FirstTimeGuide({ title, text, dismiss }: Props) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    try {
      setShown(window.localStorage.getItem(KEY) !== "1");
    } catch {
      setShown(true);
    }
  }, []);
  if (!shown) return null;
  return (
    <section className="notice guide stack" aria-label={title}>
      <strong>{title}</strong>
      <p>{text}</p>
      <div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            try {
              window.localStorage.setItem(KEY, "1");
            } catch {
              /* storage blocked: it simply shows again next time */
            }
            setShown(false);
          }}
        >
          {dismiss}
        </button>
      </div>
    </section>
  );
}
