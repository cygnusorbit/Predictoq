import { lotteryAdmin, isCsvGame } from "@/lib/lottery/adminAccess";
import { exportCsv } from "@/lib/lottery/csvExport";
import { getDrawsForExport } from "@/lib/lottery/read";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CHUNK = 500;

/** Stored draws as CSV in the same layout as the import templates. `template=1` gives the header row only. */
export async function GET(request: Request): Promise<Response> {
  const user = await lotteryAdmin();
  if (!user) return Response.json({ status: "forbidden" }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const game = params.get("game");
  if (!isCsvGame(game)) return Response.json({ status: "bad-game" }, { status: 400 });
  const template = params.get("template") === "1";
  const set = params.get("set") === "archive" ? "archive" : "official";

  let body = "\uFEFF" + exportCsv(game, [], true);
  if (!template) {
    for (let offset = 0; ; offset += CHUNK) {
      const part = await getDrawsForExport(game, offset, CHUNK, set);
      if (part.length === 0) break;
      body += exportCsv(game, part, false);
      if (part.length < CHUNK) break;
    }
  }
  const day = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="predictoq-${game}${set === "archive" ? "-archive" : ""}-${template ? "template" : day}.csv"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
