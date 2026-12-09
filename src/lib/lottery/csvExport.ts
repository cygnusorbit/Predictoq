import { CSV_HEADERS, toCsv, type CsvGame } from "@/lib/lottery/csvImport";

type ExportDraw = { drawKey: string; drawDate: string; details: string; results: { tier: string; position: number; value: string; prizeAmount: string | null }[] };

const range = (n: number, from = 1): number[] => Array.from({ length: n }, (_, i) => i + from);
const at = (d: ExportDraw, tier: string, pos: number): string => d.results.find((r) => r.tier === tier && r.position === pos)?.value ?? "";
const plain = (v: unknown): string => (typeof v === "string" && v !== "" ? v : "-");

function details(d: ExportDraw): { jackpot?: unknown; groups?: Array<{ amount?: unknown; winners?: unknown }> } {
  try {
    return JSON.parse(d.details) as { jackpot?: unknown; groups?: Array<{ amount?: unknown; winners?: unknown }> };
  } catch {
    return {};
  }
}

/** Rows (without the header) in exactly the vendor import format, so an export can be imported again. */
export function exportRows(game: CsvGame, draws: ExportDraw[]): string[][] {
  if (game === "sg_toto") {
    return draws.map((d) => {
      const x = details(d);
      const groups = range(7).flatMap((g) => {
        const grp = x.groups?.[g - 1];
        return [plain(grp?.amount), grp?.winners === null || grp?.winners === undefined ? "-" : String(grp.winners)];
      });
      return [d.drawKey, d.drawDate, ...range(6).map((n) => String(Number(at(d, "main", n)))), String(Number(at(d, "additional", 1))), plain(x.jackpot), ...groups];
    });
  }
  if (game === "sg_4d") {
    return draws.map((d) => [d.drawKey, d.drawDate, at(d, "first", 1), at(d, "second", 1), at(d, "third", 1), ...range(10).map((n) => at(d, "starter", n)), ...range(10).map((n) => at(d, "consolation", n))]);
  }
  return draws.flatMap((d) => d.results.map((r) => [d.drawDate, r.tier, String(r.position), r.value, r.prizeAmount ?? ""]));
}

export function exportCsv(game: CsvGame, draws: ExportDraw[], withHeader = true): string {
  return toCsv([...(withHeader ? [CSV_HEADERS[game]] : []), ...exportRows(game, draws)]);
}
