"use client";

import Link from "next/link";
import { useActionState } from "react";
import { confirmEnrol, regenerateCodes, type CodesState } from "./actions";

const EMPTY: CodesState = {};

export type TwoStepLabels = { codesSaved: string; saved: string; enrolCode: string; turnOn: string; regenCode: string; regenerate: string };

function Codes({ codes, labels }: { codes: string[]; labels: TwoStepLabels }) {
  return (
    <div className="stack">
      <div className="notice good" role="status">{labels.codesSaved}</div>
      <pre className="panel" style={{ margin: 0, fontFamily: "var(--font-mono, monospace)", lineHeight: 1.8 }}>{codes.join("\n")}</pre>
      <Link href="/admin" className="btn primary">{labels.saved}</Link>
    </div>
  );
}

export function ConfirmForm({ labels }: { labels: TwoStepLabels }) {
  const [state, action, pending] = useActionState(confirmEnrol, EMPTY);
  if (state.codes) return <Codes codes={state.codes} labels={labels} />;
  return (
    <form action={action} className="stack">
      {state.error ? <div className="notice bad" role="alert">{state.error}</div> : null}
      <div className="field">
        <label htmlFor="enrol-code">{labels.enrolCode}</label>
        <input id="enrol-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} className="input" required />
      </div>
      <button type="submit" className="btn primary" disabled={pending}>{labels.turnOn}</button>
    </form>
  );
}

export function RegenerateForm({ labels }: { labels: TwoStepLabels }) {
  const [state, action, pending] = useActionState(regenerateCodes, EMPTY);
  if (state.codes) return <Codes codes={state.codes} labels={labels} />;
  return (
    <form action={action} className="stack">
      {state.error ? <div className="notice bad" role="alert">{state.error}</div> : null}
      <div className="field">
        <label htmlFor="regen-code">{labels.regenCode}</label>
        <input id="regen-code" name="code" autoComplete="one-time-code" maxLength={40} className="input" required />
      </div>
      <button type="submit" className="btn" disabled={pending}>{labels.regenerate}</button>
    </form>
  );
}
