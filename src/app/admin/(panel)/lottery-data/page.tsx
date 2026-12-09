import { LotteryImportForm } from "@/components/LotteryImportForm";
import { requirePermission } from "@/lib/auth/current";
import { lotteryCounts } from "@/lib/lottery/store";

export const dynamic = "force-dynamic";

const GAMES = [
  { code: "sg_toto", name: "Singapore TOTO" },
  { code: "sg_4d", name: "Singapore 4D" },
  { code: "th_glo", name: "Thailand GLO" },
];

export default async function LotteryDataPage() {
  await requirePermission("settings.edit");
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
            <thead><tr><th>Game</th><th className="num">Draws</th><th>From</th><th>To</th><th>Download</th></tr></thead>
            <tbody>
              {GAMES.map((g) => {
                const c = byCode.get(g.code);
                return (
                  <tr key={g.code}>
                    <td>{g.name}</td>
                    <td className="num">{(c?.draws ?? 0).toLocaleString("en-US")}</td>
                    <td>{c?.first?.slice(0, 10) ?? "-"}</td>
                    <td>{c?.last?.slice(0, 10) ?? "-"}</td>
                    <td className="row">
                      <a className="btn" href={`/api/admin/lottery-export?game=${g.code}`}>Export CSV</a>
                      <a className="btn" href={`/api/admin/lottery-export?game=${g.code}&template=1`}>Blank template</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel stack">
        <h2>Import a CSV</h2>
        <p className="muted">Start with Check file: it reads every row and lists each problem with its row number. Switch the slide off to save. A file with any problem saves nothing. Draws already stored are skipped, and a draw that disagrees with the stored one is reported and never overwritten.</p>
        <LotteryImportForm games={GAMES} />
      </section>
    </div>
  );
}
