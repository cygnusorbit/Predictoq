import Link from "next/link";
import { Toggle } from "@/components/Toggle";
import { requirePermission } from "@/lib/auth/current";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import type { T } from "@/lib/t";
import { languageOverview } from "@/lib/languageOverview";
import { flatten, problemCount, type Messages } from "@/lib/translationStatus";
import en from "../../../../../../messages/en.json";
import { saveLanguages } from "./actions";

export const dynamic = "force-dynamic";

const SHOWN = 300;
const english = flatten(en as Messages);

function KeyList({ t, title, keys, hint, showEnglish }: { t: T; title: string; keys: string[]; hint: string; showEnglish: boolean }) {
  if (keys.length === 0) return null;
  return (
    <details>
      <summary>{title} ({keys.length})</summary>
      <p className="muted">{hint}</p>
      <ul className="stack" style={{ gap: "var(--sp-1)", paddingLeft: "var(--sp-4)" }}>
        {keys.slice(0, SHOWN).map((k) => (
          <li key={k}>
            <code>{k}</code>
            {showEnglish ? <span className="muted"> · {english[k]}</span> : null}
          </li>
        ))}
      </ul>
      {keys.length > SHOWN ? <p className="muted">{tr(t, "admin.languages.list.showingFirst", "Showing the first {n}.", { n: SHOWN })}</p> : null}
    </details>
  );
}

export default async function LanguagesPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requirePermission("settings.edit");
  const t = await getT();
  const L = (key: string, fallback: string, vars?: Record<string, string | number>): string => tr(t, `admin.languages.${key}`, fallback, vars);
  const { saved } = await searchParams;
  const o = await languageOverview();
  return (
    <div className="stack">
      <h2>{L("title", "Languages")}</h2>
      <p className="muted">
        {L("intro", "Each language is a file in the messages folder. This page compares every language with English and flags what is missing, blank or broken. A red dot in the admin menu means a language that is switched on needs attention.")}
      </p>
      {saved ? <div className="notice good" role="status">{L("saved", "Saved.")}</div> : null}
      {o.attention > 0 ? <div className="notice bad" role="alert">{L("attention", "{n} thing(s) need attention in languages that are switched on.", { n: o.attention })}</div> : <div className="notice good" role="status">{L("allGood", "Nothing needs attention.")}</div>}

      <form action={saveLanguages} className="stack">
        {o.languages.map((l) => {
          const r = l.report;
          const problems = r ? problemCount(r) : 0;
          return (
            <section key={l.code} className="panel stack">
              <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <h3>{l.name} <span className="muted">{l.native} · {l.code}</span></h3>
                  <div className="muted">{r ? L("comparedWithEnglish", "Compared with English.") : L("baseLanguage", "The base language. Every other language is checked against it. Always on.")}</div>
                </div>
                {l.setting !== null ? (
                  <div className="row" style={{ gap: "var(--sp-2)" }}>
                    <span>{L("shownToVisitors", "Shown to visitors")}</span>
                    <Toggle name={l.setting} label={L("showLanguage", "Show {name} to visitors", { name: l.name })} defaultChecked={l.enabled} />
                  </div>
                ) : null}
              </div>
              {r ? (
                <>
                  <div className="row">
                    <span className={problems === 0 ? "badge good" : "badge bad"}>{L("translated", "{done} of {total} translated", { done: r.translated, total: r.total })}</span>
                    {r.missing.length > 0 ? <span className="badge bad">{L("nMissing", "{n} missing", { n: r.missing.length })}</span> : null}
                    {r.empty.length > 0 ? <span className="badge bad">{L("nBlank", "{n} blank", { n: r.empty.length })}</span> : null}
                    {r.brokenVariables.length > 0 ? <span className="badge bad">{L("nBroken", "{n} with changed variables", { n: r.brokenVariables.length })}</span> : null}
                    {r.sameAsEnglish.length > 0 ? <span className="badge warn">{L("nSame", "{n} same as English, check", { n: r.sameAsEnglish.length })}</span> : null}
                    {r.extra.length > 0 ? <span className="badge">{L("nExtra", "{n} not in English", { n: r.extra.length })}</span> : null}
                    {!l.enabled && problems > 0 ? <span className="badge warn">{L("notShown", "Not shown, so no alert")}</span> : null}
                  </div>
                  <KeyList t={t} title={L("list.missing", "Missing")} keys={r.missing} hint={L("list.missingHint", "These show in English until translated.")} showEnglish />
                  <KeyList t={t} title={L("list.blank", "Blank")} keys={r.empty} hint={L("list.blankHint", "Present but empty.")} showEnglish />
                  <KeyList t={t} title={L("list.broken", "Changed variables")} keys={r.brokenVariables} hint={L("list.brokenHint", "The text must keep the same variables in curly braces as English, or the page can show wrong words or fail.")} showEnglish />
                  <KeyList t={t} title={L("list.same", "Same as English, check")} keys={r.sameAsEnglish} hint={L("list.sameHint", "Fine for names and brands. Otherwise probably not translated yet.")} showEnglish />
                  <KeyList t={t} title={L("list.extra", "Not in English")} keys={r.extra} hint={L("list.extraHint", "Harmless leftovers. They can be deleted from the file.")} showEnglish={false} />
                </>
              ) : null}
              {l.code === "th" ? (
                <div className="row">
                  <span className={o.notesWithoutThai === 0 ? "badge good" : "badge bad"}>
                    {o.notesWithoutThai === 0 ? L("notesAllThai", "All ticker notes have Thai text") : L("notesMissingThai", "{n} ticker note(s) without Thai text", { n: o.notesWithoutThai })}
                  </span>
                  {o.notesWithoutThai > 0 ? <Link href="/admin/settings/ticker">{L("openTicker", "Open Ticker")}</Link> : null}
                </div>
              ) : null}
            </section>
          );
        })}
        <div className="row"><button type="submit" className="btn primary">{L("save", "Save")}</button></div>
      </form>

      {o.unregistered.length > 0 ? (
        <section className="panel stack">
          <h3>{L("unregisteredTitle", "Language files not registered")}</h3>
          <p className="muted">{L("unregisteredBody", "These files exist but the site does not use them yet: {list}. Ask Claude to register the language.", { list: o.unregistered.map((c) => `${c}.json`).join(", ") })}</p>
        </section>
      ) : null}
      <section className="panel stack">
        <h3>{L("addingTitle", "Adding a language")}</h3>
        <p className="muted">{L("addingBody", "Copy messages/en.json to messages/xx.json (xx is the new language code), translate the values, then ask Claude to register it. It appears here with its progress, and stays hidden from visitors until you switch it on.")}</p>
      </section>
    </div>
  );
}
