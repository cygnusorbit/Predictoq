"use client";

import { useState } from "react";

type Game = { code: string; name: string };
/** Texts built on the server in the admin's language. Templates keep {n}-style holes that fill() replaces. */
export type ImportLabels = {
  game: string; source: string; sourceOfficial: string; sourceHuay: string; file: string; archiveNote: string;
  switchLabel: string; checkOnlyOn: string; checkOnlyOff: string; btnCheck: string; btnImport: string;
  errNotAllowed: string; errTooBig: string; errNoFile: string; errFailed: string; errFailedShort: string;
  noDraws: string; problems: string; imported: string; valid: string; more: string; conflictsLabel: string;
};
const fill = (text: string, vars: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
type Result = {
  status: string; saved: boolean; file: string; rows: number; errorCount: number; errors: string[];
  added: number; skipped: number; conflicts: string[];
};

/** Check or import a vendor CSV. The slide is on by default, so a file is only checked until it is switched off. */
export function LotteryImportForm({ games, labels }: { games: Game[]; labels: ImportLabels }) {
  const [game, setGame] = useState(games[0]?.code ?? "");
  const [source, setSource] = useState("official");
  const [checkOnly, setCheckOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    data.set("game", game);
    data.set("save", checkOnly ? "0" : "1");
    data.set("source", game === "th_glo" ? source : "official");
    setBusy(true);
    setMessage(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/lottery-import", { method: "POST", body: data });
      if (res.status === 403) throw new Error(labels.errNotAllowed);
      if (res.status === 413) throw new Error(labels.errTooBig);
      if (res.status === 400) throw new Error(labels.errNoFile);
      if (!res.ok) throw new Error(labels.errFailed);
      setResult((await res.json()) as Result);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : labels.errFailedShort);
    } finally {
      setBusy(false);
    }
  };

  const verdict = (r: Result): string => {
    if (r.status === "problems") return r.rows === 0 && r.errorCount === 0 ? labels.noDraws : fill(labels.problems, { n: r.errorCount });
    if (r.saved) return fill(labels.imported, { added: r.added, skipped: r.skipped, conflicts: r.conflicts.length });
    return fill(labels.valid, { rows: r.rows, added: r.added, skipped: r.skipped, conflicts: r.conflicts.length });
  };

  return (
    <form className="stack" onSubmit={submit}>
      <div className="importgrid">
        <div className="field">
          <label htmlFor="imp-game">{labels.game}</label>
          <select id="imp-game" className="input" value={game} onChange={(e) => setGame(e.target.value)}>
            {games.map((g) => <option key={g.code} value={g.code}>{g.name}</option>)}
          </select>
        </div>
        {game === "th_glo" ? (
          <div className="field">
            <label htmlFor="imp-source">{labels.source}</label>
            <select id="imp-source" className="input" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="official">{labels.sourceOfficial}</option>
              <option value="huayreview">{labels.sourceHuay}</option>
            </select>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="imp-file">{labels.file}</label>
          <input id="imp-file" className="input" type="file" name="file" accept=".csv,text/csv" required />
        </div>
      </div>
      {game === "th_glo" && source === "huayreview" ? <p className="muted">{labels.archiveNote}</p> : null}
      <div className="importbar">
        <div className="row">
          <button type="button" role="switch" aria-checked={checkOnly} aria-label={labels.switchLabel} className="toggle" onClick={() => setCheckOnly((v) => !v)} />
          <span>{checkOnly ? labels.checkOnlyOn : labels.checkOnlyOff}</span>
        </div>
        <button type="submit" className="btn primary" disabled={busy} aria-busy={busy}>{checkOnly ? labels.btnCheck : labels.btnImport}</button>
      </div>
      {message ? <p className="drawfind-error" role="alert">{message}</p> : null}
      {result ? (
        <div className="stack" role="status">
          <p><strong>{result.file}</strong>: {verdict(result)}</p>
          {result.errors.length > 0 ? (
            <ul className="importerrors">
              {result.errors.map((er, i) => <li key={i}>{er}</li>)}
              {result.errorCount > result.errors.length ? <li className="muted">{fill(labels.more, { n: result.errorCount - result.errors.length })}</li> : null}
            </ul>
          ) : null}
          {result.conflicts.length > 0 ? <p className="muted">{fill(labels.conflictsLabel, { list: result.conflicts.join(", ") })}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
