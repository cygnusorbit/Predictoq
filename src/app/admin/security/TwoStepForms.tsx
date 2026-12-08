"use client";

import Link from "next/link";
import { useActionState } from "react";
import { confirmEnrol, regenerateCodes, type CodesState } from "./actions";

const EMPTY: CodesState = {};

function Codes({ codes }: { codes: string[] }) {
  return (
    <div className="stack">
      <div className="notice good" role="status">Save these recovery codes now. Each works once, and they are not shown again.</div>
      <pre className="panel" style={{ margin: 0, fontFamily: "var(--font-mono, monospace)", lineHeight: 1.8 }}>{codes.join("\n")}</pre>
      <Link href="/admin" className="btn primary">I saved them, continue</Link>
    </div>
  );
}

export function ConfirmForm() {
  const [state, action, pending] = useActionState(confirmEnrol, EMPTY);
  if (state.codes) return <Codes codes={state.codes} />;
  return (
    <form action={action} className="stack">
      {state.error ? <div className="notice bad" role="alert">{state.error}</div> : null}
      <div className="field">
        <label htmlFor="enrol-code">6-digit code from the app</label>
        <input id="enrol-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} className="input" required />
      </div>
      <button type="submit" className="btn primary" disabled={pending}>Turn on two-step</button>
    </form>
  );
}

export function RegenerateForm() {
  const [state, action, pending] = useActionState(regenerateCodes, EMPTY);
  if (state.codes) return <Codes codes={state.codes} />;
  return (
    <form action={action} className="stack">
      {state.error ? <div className="notice bad" role="alert">{state.error}</div> : null}
      <div className="field">
        <label htmlFor="regen-code">Current code (app or recovery code)</label>
        <input id="regen-code" name="code" autoComplete="one-time-code" maxLength={40} className="input" required />
      </div>
      <button type="submit" className="btn" disabled={pending}>Make new recovery codes</button>
    </form>
  );
}
