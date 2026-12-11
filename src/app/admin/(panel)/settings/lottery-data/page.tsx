import { LotteryImportForm } from "@/components/LotteryImportForm";
import { Toggle } from "@/components/Toggle";
import { requirePermission } from "@/lib/auth/current";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { magnumPasses, verifyMagnumGame, type MagnumVerification } from "@/lib/lottery/magnum";
import type { MagnumGameCode } from "@/lib/lottery/normalize";
import { getDrawsForExport } from "@/lib/lottery/read";
import { IMPORT_SOURCES, lotteryCounts } from "@/lib/lottery/store";
import { ARCHIVE_GAMES, archiveSettingKey } from "@/lib/lottery/countries";
import { getSettingValues } from "@/lib/settings";
import { passes, verifyGame, type Verification } from "@/lib/lottery/verify";
import { saveArchiveSwitches } from "./actions";

export const dynamic = "force-dynamic";

const GAMES = [
  { code: "sg_toto", name: "Singapore TOTO" },
  { code: "sg_4d", name: "Singapore 4D" },
  { code: "th_glo", name: "Thailand GLO" },
];

/** Malaysia (Magnum). Loaded by the collector and `npm run import-lottery`, so there is no CSV import or export for these yet. */
const MALAYSIA_GAMES: { code: MagnumGameCode; name: string }[] = [
  { code: "my_magnum_4d", name: "Magnum 4D" },
  { code: "my_magnum_life", name: "Magnum Life" },
  { code: "my_magnum_powerball", name: "Magnum Powerball (ended 2018)" },
];
const SHOWN_GAMES = [...GAMES, ...MALAYSIA_GAMES];
const isMalaysia = (code: string): boolean => MALAYSIA_GAMES.some((g) => g.code === code);
const isMagnumReport = (r: Verification | MagnumVerification): r is MagnumVerification => "numberNotes" in r;

type Props = { searchParams: Promise<{ verify?: string; set?: string; archiveSaved?: string; archiveError?: string }> };

async function runVerification(code: "sg_toto" | "sg_4d" | "th_glo", set: "official" | "archive"): Promise<Verification> {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const part = await getDrawsForExport(code, offset, 500, set);
    rows.push(...part);
    if (part.length < 500) break;
  }
  return verifyGame(code, rows);
}

async function runMagnumVerification(code: MagnumGameCode): Promise<MagnumVerification> {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const part = await getDrawsForExport(code, offset, 500, "official");
    rows.push(...part);
    if (part.length < 500) break;
  }
  return verifyMagnumGame(code, rows.map((r) => ({ drawKey: r.drawKey, drawDate: r.drawDate, results: r.results.map((x) => ({ tier: x.tier, position: x.position, value: x.value })) })));
}

export default async function LotteryDataPage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const t = await getT();
  const L = (key: string, fallback: string, vars?: Record<string, string | number>): string => tr(t, `admin.lotteryData.${key}`, fallback, vars);
  // Same public keys the site uses (app.lottery.games.*), so one name per game in every language.
  const gameName = (code: string, fallback: string): string => {
    const name = tr(t, `app.lottery.games.${code}`, fallback);
    return code === "my_magnum_powerball" ? L("powerballEnded", "{name} (ended 2018)", { name }) : name;
  };
  const { verify, set, archiveSaved, archiveError } = await searchParams;
  const archive = set === "archive";
  const verifyCode = GAMES.find((g) => g.code === verify)?.code as "sg_toto" | "sg_4d" | "th_glo" | undefined;
  const magnumCode = MALAYSIA_GAMES.find((g) => g.code === verify)?.code;
  const report: Verification | MagnumVerification | null = verifyCode
    ? await runVerification(verifyCode, archive ? "archive" : "official").catch(() => null)
    : magnumCode
      ? await runMagnumVerification(magnumCode).catch(() => null)
      : null;
  const keep = (k: string): string => `{${k}}`;
  const il = (key: string, fallback: string, vars?: Record<string, string>): string => L(`import.${key}`, fallback, vars);
  const importLabels = {
    game: il("game", "Game"), source: il("source", "Source of the file"), sourceOfficial: il("sourceOfficial", "Official (GLO)"),
    sourceHuay: il("sourceHuay", "Third-party archive (huayreview.net)"), file: il("file", "CSV file"),
    archiveNote: il("archiveNote", "Saved as third-party archive: kept apart from official GLO draws. It is shown on the site and in statistics only while its archive switch is on."),
    switchLabel: il("switchLabel", "Check only, do not save"), checkOnlyOn: il("checkOnlyOn", "Check only: nothing is saved"),
    checkOnlyOff: il("checkOnlyOff", "Save valid draws to the database"), btnCheck: il("btnCheck", "Check file"), btnImport: il("btnImport", "Import file"),
    errNotAllowed: il("errNotAllowed", "You are not allowed to import data. Sign in again."),
    errTooBig: il("errTooBig", "The file is larger than 10 MB. Split it and send it in parts."),
    errNoFile: il("errNoFile", "Choose a game and a CSV file."), errFailed: il("errFailed", "The import could not be completed. Try again."),
    errFailedShort: il("errFailedShort", "The import could not be completed."), noDraws: il("noDraws", "No draws found in the file."),
    problems: il("problems", "{n} problem(s) found. Nothing was saved. Fix the rows below and upload the file again.", { n: keep("n") }),
    imported: il("imported", "Imported {added} new draw(s). {skipped} already stored, {conflicts} that disagree with what is stored (left unchanged).", { added: keep("added"), skipped: keep("skipped"), conflicts: keep("conflicts") }),
    valid: il("valid", "File is valid: {rows} draw(s). Would add {added}, {skipped} already stored, {conflicts} disagree with what is stored. Nothing was saved yet.", { rows: keep("rows"), added: keep("added"), skipped: keep("skipped"), conflicts: keep("conflicts") }),
    more: il("more", "and {n} more", { n: keep("n") }),
    conflictsLabel: il("conflictsLabel", "Disagreeing draws (kept as stored): {list}", { list: keep("list") }),
  };
  const counts = await lotteryCounts().catch(() => []);
  const byCode = new Map(counts.map((c) => [c.code, c]));
  const settingValues = await getSettingValues();
  return (
    <div className="stack">
      <h2>{L("title", "Lottery data")}</h2>
      <p className="muted">{L("intro", "Import draws from a vendor CSV, or download what is stored in the same layout. An exported file can be imported again.")}</p>

      <section className="panel stack">
        <h3>{L("storedNow", "Stored now")}</h3>
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>{L("col.game", "Game")}</th><th className="num">{L("col.draws", "Draws")}</th><th className="num">{L("col.archive", "Archive")}</th><th>{L("col.from", "From")}</th><th>{L("col.to", "To")}</th><th>{L("col.download", "Download")}</th></tr></thead>
            <tbody>
              {SHOWN_GAMES.map((g) => {
                const c = byCode.get(g.code);
                return (
                  <tr key={g.code}>
                    <td>{gameName(g.code, g.name)}</td>
                    <td className="num">{(c?.draws ?? 0).toLocaleString("en-US")}</td>
                    <td className="num">{(c?.archive ?? 0).toLocaleString("en-US")}</td>
                    <td className="nowrap">{c?.first?.slice(0, 10) ?? "-"}</td>
                    <td className="nowrap">{c?.last?.slice(0, 10) ?? "-"}</td>
                    <td className="row">
                      {isMalaysia(g.code) ? null : (
                        <>
                          <a className="btn" href={`/api/admin/lottery-export?game=${g.code}`}>{L("exportCsv", "Export CSV")}</a>
                          <a className="btn" href={`/api/admin/lottery-export?game=${g.code}&template=1`}>{L("blankTemplate", "Blank template")}</a>
                        </>
                      )}
                      <a className="btn" href={`/admin/settings/lottery-data?verify=${g.code}#verify`}>{L("verify", "Verify")}</a>
                      {(c?.archive ?? 0) > 0 ? <a className="btn" href={`/api/admin/lottery-export?game=${g.code}&set=archive`}>{L("exportArchive", "Export archive")}</a> : null}
                      {(c?.archive ?? 0) > 0 ? <a className="btn" href={`/admin/settings/lottery-data?verify=${g.code}&set=archive#verify`}>{L("verifyArchive", "Verify archive")}</a> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel stack" id="archive">
        <h3>{L("archive.title", "Third-party archive")}</h3>
        <p className="muted">{L("archive.intro", "Archive draws are stored apart from the official draws and are never changed. Switch one on to add its draws to that game's pages, search and statistics. Switch it off to take them out again.")}</p>
        {archiveSaved !== undefined ? <div className="notice good" role="status">{L("archive.saved", "Saved.")}</div> : null}
        {archiveError ? <div className="notice bad" role="alert">{archiveError}</div> : null}
        <form action={saveArchiveSwitches} className="stack">
          <div className="switchgrid">
            {ARCHIVE_GAMES.map((code) => {
              const key = archiveSettingKey(code);
              const on = settingValues[key] === "1";
              const name = gameName(code, SHOWN_GAMES.find((g) => g.code === code)?.name ?? code);
              return (
                <section key={code} className="panel switchbox">
                  <div>
                    <div className="muted">{IMPORT_SOURCES.huayreview?.label}</div>
                    <h4>{name}</h4>
                  </div>
                  <div className="muted">{L("archive.count", "{n} archive draw(s) stored.", { n: (byCode.get(code)?.archive ?? 0).toLocaleString("en-US") })}</div>
                  <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                    <span className={on ? "badge good" : "badge warn"}>{on ? L("archive.on", "Combined with official draws") : L("archive.off", "Kept apart")}</span>
                    <Toggle name={key} label={L("archive.toggle", "Combine the {name} archive with the official draws", { name })} defaultChecked={on} />
                  </div>
                </section>
              );
            })}
          </div>
          <div className="row">
            <button type="submit" className="btn primary">{L("archive.save", "Save")}</button>
          </div>
        </form>
      </section>

      {report ? (
        <section className="panel stack" id="verify">
          <h3>{L(archive ? "verificationArchive" : "verification", archive ? "Verification: {name} (third-party archive)" : "Verification: {name}", { name: gameName(report.code, SHOWN_GAMES.find((g) => g.code === report.code)?.name ?? report.code) })}</h3>
          <p><strong>{(isMagnumReport(report) ? magnumPasses(report) : passes(report)) ? L("noErrors", "No data errors found.") : L("problemsFound", "Problems found.")}</strong> {L("drawsRange", "{draws} draws, {from} to {to}.", { draws: report.draws.toLocaleString("en-US"), from: report.from ?? "-", to: report.to ?? "-" })} {archive ? L("archiveSource", "Third-party archive (huayreview.net, CC BY 4.0), kept apart from the official GLO draws.") : report.source}</p>
          <ul className="stack">
            {report.checks.map((c) => <li key={c.name}><strong>{c.ok ? L("passed", "Passed") : L("lookAtThis", "Look at this")}:</strong> {c.name}. <span className="muted">{c.detail}</span></li>)}
          </ul>
          {report.gaps.length > 0 ? (
            <div className="tablewrap">
              <table className="table">
                <thead><tr><th>{L("gap.from", "Gap from")}</th><th>{L("gap.to", "To")}</th><th className="num">{L("gap.days", "Days")}</th></tr></thead>
                <tbody>{report.gaps.map((g) => <tr key={g.from}><td className="nowrap">{g.from}</td><td className="nowrap">{g.to}</td><td className="num">{g.days}</td></tr>)}</tbody>
              </table>
            </div>
          ) : null}
          {isMagnumReport(report) && report.numberNotes.length > 0 ? (
            <p className="muted">{L("numberNotes", "{count} draw number(s) to look at (not errors, Magnum skips and restarts numbers on some nights): {list}{more}", { count: report.numberNotes.length.toLocaleString("en-US"), list: report.numberNotes.slice(0, 12).join("; "), more: report.numberNotes.length > 12 ? L("andMore", "; and more.") : "." })}</p>
          ) : null}
          <p className="muted">{L("handCheck", "Check these draws by hand against the official page: {list}.", { list: report.handCheck.map((d) => `${d.drawKey} (${d.drawDate})`).join(", ") })}</p>
        </section>
      ) : null}

      <section className="panel stack">
        <h3>{L("importTitle", "Import a CSV")}</h3>
        <p className="muted">{L("importIntro", "Start with Check file: it reads every row and lists each problem with its row number. Switch the slide off to save. A file with any problem saves nothing. Draws already stored are skipped, and a draw that disagrees with the stored one is reported and never overwritten.")}</p>
        <LotteryImportForm games={GAMES.map((g) => ({ ...g, name: gameName(g.code, g.name) }))} labels={importLabels} />
      </section>
    </div>
  );
}
