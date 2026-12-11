"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toggleStar } from "@/app/actions/favorites";

export type StarLabels = { add: string; remove: string; signIn: string; full: string; failed: string };

/**
 * Star to follow a market or lottery game on My Dashboard. Visitors get a link to sign in that comes back here.
 * The star changes at once and goes back if the server refuses, with the reason read out.
 */
export function FavoriteStar({ kind, refCode, initial, signedIn, next, name, labels }: { kind: "series" | "lottery"; refCode: string; initial: boolean; signedIn: boolean; next: string; name: string; labels: StarLabels }) {
  const [on, setOn] = useState(initial);
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const fill = (s: string) => s.split("{name}").join(name);
  if (!signedIn) {
    return (
      <Link className="star" href={`/login?next=${encodeURIComponent(next)}`} aria-label={fill(labels.signIn)} title={fill(labels.signIn)}>☆</Link>
    );
  }
  const click = () => {
    const was = on;
    setOn(!was);
    setNote("");
    start(async () => {
      const r = await toggleStar(kind, refCode);
      if (r.status === "ok") setOn(r.on);
      else {
        setOn(was);
        setNote(r.status === "full" ? labels.full : labels.failed);
      }
    });
  };
  return (
    <span className="starwrap">
      <button type="button" className={on ? "star on" : "star"} aria-pressed={on} aria-busy={busy} aria-label={fill(on ? labels.remove : labels.add)} title={fill(on ? labels.remove : labels.add)} onClick={click}>
        {on ? "★" : "☆"}
      </button>
      {note ? <span className="starnote" role="status">{note}</span> : null}
    </span>
  );
}
