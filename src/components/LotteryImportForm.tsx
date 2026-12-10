"use client";

import { useState } from "react";

type Game = { code: string; name: string };
type Result = {
  status: string; saved: boolean; file: string; rows: number; errorCount: number; errors: string[];
  added: number; skipped: number; conflicts: string[];
};

/** Check or import a vendor CSV. The slide is on by default, so a file is only checked until it is switched off. */
export function LotteryImportForm({ games }: { games: Game[] }) {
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
      if (res.status === 403) throw new Error("You are not allowed to import data. Sign in again.");
      if (res.status === 413) throw new Error("The file is larger than 10 MB. Split it and send it in parts.");
      if (res.status === 400) throw new Error("Choose a game and a CSV file.");
      if (!res.ok) throw new Error("The import could not be completed. Try again.");
      setResult((await res.json()) as Result);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "The import could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const verdict = (r: Result): string => {
    if (r.status === "problems") return r.rows === 0 && r.errorCount === 0 ? "No draws found in the file." : `${r.errorCount} problem(s) found. Nothing was saved. Fix the rows below and upload the file again.`;
    if (r.saved) return `Imported ${r.added} new draw(s). ${r.skipped} already stored, ${r.conflicts.length} that disagree with what is stored (left unchanged).`;
    return `File is valid: ${r.rows} draw(s). Would add ${r.added}, ${r.skipped} already stored, ${r.conflicts.length} disagree with what is stored. Nothing was saved yet.`;
  };

  return (
    <form className="stack" onSubmit={submit}>
      <div className="importgrid">
        <div className="field">
          <label htmlFor="imp-game">Game</label>
          <select id="imp-game" className="input" value={game} onChange={(e) => setGame(e.target.value)}>
            {games.map((g) => <option key={g.code} value={g.code}>{g.name}</option>)}
          </select>
        </div>
        {game === "th_glo" ? (
          <div className="field">
            <label htmlFor="imp-source">Source of the file</label>
            <select id="imp-source" className="input" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="official">Official (GLO)</option>
              <option value="huayreview">Third-party archive (huayreview.net)</option>
            </select>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="imp-file">CSV file</label>
          <input id="imp-file" className="input" type="file" name="file" accept=".csv,text/csv" required />
        </div>
      </div>
      {game === "th_glo" && source === "huayreview" ? <p className="muted">Saved as third-party archive: kept apart from official GLO draws and not shown on the site or in statistics.</p> : null}
      <div className="importbar">
        <div className="row">
          <button type="button" role="switch" aria-checked={checkOnly} aria-label="Check only, do not save" className="toggle" onClick={() => setCheckOnly((v) => !v)} />
          <span>{checkOnly ? "Check only: nothing is saved" : "Save valid draws to the database"}</span>
        </div>
        <button type="submit" className="btn primary" disabled={busy} aria-busy={busy}>{checkOnly ? "Check file" : "Import file"}</button>
      </div>
      {message ? <p className="drawfind-error" role="alert">{message}</p> : null}
      {result ? (
        <div className="stack" role="status">
          <p><strong>{result.file}</strong>: {verdict(result)}</p>
          {result.errors.length > 0 ? (
            <ul className="importerrors">
              {result.errors.map((er, i) => <li key={i}>{er}</li>)}
              {result.errorCount > result.errors.length ? <li className="muted">and {result.errorCount - result.errors.length} more</li> : null}
            </ul>
          ) : null}
          {result.conflicts.length > 0 ? <p className="muted">Disagreeing draws (kept as stored): {result.conflicts.join(", ")}</p> : null}
        </div>
      ) : null}
    </form>
  );
}
