import { LotteryImportForm } from "@/components/LotteryImportForm";
import { requirePermission } from "@/lib/auth/current";
import { getDrawsForExport } from "@/lib/lottery/read";
import { lotteryCounts } from "@/lib/lottery/store";
import { passes, verifyGame, type Verification } from "@/lib/lottery/verify";

export const dynamic = "force-dynamic";

const GAMES = [
  { code: "sg_toto", name: "Singapore TOTO" },
  { code: "sg_4d", name: "Singapore 4D" },
  { code: "th_glo", name: "Thailand GLO" },
];

type Props = { searchParams: Promise<{ verify?: string; set?: string }> };

async function runVerification(code: "sg_toto" | "sg_4d" | "th_glo", set: "official" | "archive"): Promise<Verification> {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const part = await getDrawsForExport(code, offset, 500, set);
    rows.push(...part);
    if (part.length < 500) break;
  }
  return verifyGame(code, rows);
}

export default async function LotteryDataPage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { verify, set } = await searchParams;
  const archive = set === "archive";
  const verifyCode = GAMES.find((g) => g.code === verify)?.code as "sg_toto" | "sg_4d" | "th_glo" | undefined;
  const report = verifyCode ? await runVerification(verifyCode, archive ? "archive" : "official").catch(() => null) : null;
  const counts = await lotteryCounts().catch(() => []);
  const byCode = new Map(counts.map((c) => [c.code, c]));
  return (
    <div className="stack">
      <h1>Lottery data</h1>
      <p className="muted">Import draws from a vendor CSV, or download what is stored in the same layout. An exported file can be imported again.</p>

      <section className="panel stack">
        <h2>Stored now</h2>
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>Game</th><th className="num">Draws</th><th className="num">Archive</th><th>From</th><th>To</th><th>Download</th></tr></thead>
            <tbody>
              {GAMES.map((g) => {
                const c = byCode.get(g.code);
                return (
                  <tr key={g.code}>
                    <td>{g.name}</td>
                    <td className="num">{(c?.draws ?? 0).toLocaleString("en-US")}</td>
                    <td className="num">{(c?.archive ?? 0).toLocaleString("en-US")}</td>
                    <td>{c?.first?.slice(0, 10) ?? "-"}</td>
                    <td>{c?.last?.slice(0, 10) ?? "-"}</td>
                    <td className="row">
                      <a className="btn" href={`/api/admin/lottery-export?game=${g.code}`}>Export CSV</a>
                      <a className="btn" href={`/api/admin/lottery-export?game=${g.code}&template=1`}>Blank template</a>
                      <a className="btn" href={`/admin/lottery-data?verify=${g.code}#verify`}>Verify</a>
                      {(c?.archive ?? 0) > 0 ? <a className="btn" href={`/api/admin/lottery-export?game=${g.code}&set=archive`}>Export archive</a> : null}
                      {(c?.archive ?? 0) > 0 ? <a className="btn" href={`/admin/lottery-data?verify=${g.code}&set=archive#verify`}>Verify archive</a> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {report ? (
        <section className="panel stack" id="verify">
          <h2>Verification: {GAMES.find((g) => g.code === report.code)?.name}{archive ? " (third-party archive)" : ""}</h2>
          <p><strong>{passes(report) ? "No data errors found." : "Problems found."}</strong> {report.draws.toLocaleString("en-US")} draws, {report.from} to {report.to}. {archive ? "Third-party archive (huayreview.net, CC BY 4.0), kept apart from the official GLO draws." : report.source}</p>
          <ul className="stack">
            {report.checks.map((c) => <li key={c.name}><strong>{c.ok ? "Passed" : "Look at this"}:</strong> {c.name}. <span className="muted">{c.detail}</span></li>)}
          </ul>
          {report.gaps.length > 0 ? (
            <div className="tablewrap">
              <table className="table">
                <thead><tr><th>Gap from</th><th>To</th><th className="num">Days</th></tr></thead>
                <tbody>{report.gaps.map((g) => <tr key={g.from}><td>{g.from}</td><td>{g.to}</td><td className="num">{g.days}</td></tr>)}</tbody>
              </table>
            </div>
          ) : null}
          <p className="muted">Check these draws by hand against the official page: {report.handCheck.map((d) => `${d.drawKey} (${d.drawDate})`).join(", ")}.</p>
        </section>
      ) : null}

      <section className="panel stack">
        <h2>Import a CSV</h2>
        <p className="muted">Start with Check file: it reads every row and lists each problem with its row number. Switch the slide off to save. A file with any problem saves nothing. Draws already stored are skipped, and a draw that disagrees with the stored one is reported and never overwritten.</p>
        <LotteryImportForm games={GAMES} />
      </section>
    </div>
  );
}
