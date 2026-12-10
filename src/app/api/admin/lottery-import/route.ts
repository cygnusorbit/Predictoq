import { writeAudit } from "@/lib/audit";
import { lotteryAdmin, isCsvGame } from "@/lib/lottery/adminAccess";
import { importCsv } from "@/lib/lottery/csvImport";
import { IMPORT_SOURCES, addLotteryDraws } from "@/lib/lottery/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 10 * 1024 * 1024;
const SHOWN = 50;

/** Checks a vendor CSV and, when asked, saves it. Nothing is saved when any row has a problem. */
export async function POST(request: Request): Promise<Response> {
  const user = await lotteryAdmin();
  if (!user) return Response.json({ status: "forbidden" }, { status: 403 });
  const form = await request.formData();
  const game = form.get("game");
  const file = form.get("file");
  const save = form.get("save") === "1";
  if (!isCsvGame(game)) return Response.json({ status: "bad-game" }, { status: 400 });
  const sourceKey = String(form.get("source") ?? "official");
  const source = IMPORT_SOURCES[sourceKey];
  if (!source || (sourceKey !== "official" && game !== "th_glo")) return Response.json({ status: "bad-source" }, { status: 400 });
  if (!(file instanceof File) || file.size === 0) return Response.json({ status: "no-file" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ status: "too-big" }, { status: 413 });

  const report = importCsv(game, await file.text());
  const base = { file: file.name, rows: report.draws.length, errorCount: report.errors.length, errors: report.errors.slice(0, SHOWN) };
  if (report.errors.length > 0 || report.draws.length === 0) {
    return Response.json({ status: "problems", saved: false, ...base, added: 0, skipped: 0, conflicts: [] });
  }
  const result = await addLotteryDraws(report.draws, new Date().toISOString(), !save, { status: source.status, source: source.label });
  if (save) await writeAudit(user.email, "lottery.import", game, `${file.name} [${sourceKey}]: ${result.added} added, ${result.skipped} already stored, ${result.conflicts.length} conflicts`);
  return Response.json({ status: "ok", saved: save, ...base, added: result.added, skipped: result.skipped, conflicts: result.conflicts.slice(0, SHOWN) });
}
