/**
 * Vendor import format: one CSV per game. Pure code (no database); the result goes through the same checks as every other draw.
 * TOTO and 4D: one row per draw. Thailand: one row per prize number (long format).
 * Dates are YYYY-MM-DD. Numbers are text: a leading zero must survive (0123 stays 0123).
 */
import {
  LotteryDataError,
  THAI_TIERS,
  normalize4d,
  normalizeAll,
  normalizeThai,
  normalizeToto,
  type FourDRaw,
  type NormalizeReport,
  type ThaiRaw,
  type TotoRaw,
} from "@/lib/lottery/normalize";

export type CsvGame = "sg_toto" | "sg_4d" | "th_glo";

const range = (n: number, from = 1): number[] => Array.from({ length: n }, (_, i) => i + from);

export const CSV_HEADERS: Record<CsvGame, string[]> = {
  sg_toto: ["draw_number", "draw_date", ...range(6).map((n) => `n${n}`), "additional", "jackpot", ...range(7).flatMap((g) => [`g${g}_prize`, `g${g}_winners`])],
  sg_4d: ["draw_number", "draw_date", "first", "second", "third", ...range(10).map((n) => `starter_${n}`), ...range(10).map((n) => `consolation_${n}`)],
  th_glo: ["draw_date", "tier", "position", "number", "prize_amount"],
};

/** Reads CSV text (quotes, commas inside quotes, CRLF and a leading BOM are handled) into rows of cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2023-12-11" -> "11 Dec 2023", the text form the Singapore checks read. */
function sgDate(iso: string, label: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) throw new LotteryDataError(`${label}: date must be YYYY-MM-DD, found "${iso}"`);
  return `${Number(m[3])} ${MON[Number(m[2]) - 1] ?? "???"} ${m[1]}`;
}

type Table = { headerOk: boolean; missing: string[]; objects: Array<Record<string, string>> };

function table(text: string, game: CsvGame): Table {
  const rows = parseCsv(text);
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const missing = CSV_HEADERS[game].filter((h) => !head.includes(h));
  const objects = rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headerOk: missing.length === 0, missing, objects };
}

const whole = (v: string, label: string, what: string): number => {
  if (!/^\d+$/.test(v)) throw new LotteryDataError(`${label}: ${what} must be a whole number, found "${v}"`);
  return Number(v);
};

function bad(text: string, game: CsvGame): NormalizeReport | null {
  const t = table(text, game);
  return t.headerOk ? null : { draws: [], errors: [`Missing column(s): ${t.missing.join(", ")}. Start from the template.`] };
}

export function importTotoCsv(text: string): NormalizeReport {
  const stop = bad(text, "sg_toto");
  if (stop) return stop;
  const raws: Array<TotoRaw | Error> = table(text, "sg_toto").objects.map((o, i) => {
    const label = `TOTO row ${i + 2}`;
    try {
      return {
        drawNumber: whole(o.draw_number ?? "", label, "draw_number"),
        date: sgDate(o.draw_date ?? "", label),
        numbers: range(6).map((n) => whole(o[`n${n}`] ?? "", label, `n${n}`)),
        additional: whole(o.additional ?? "", label, "additional"),
        jackpot: o.jackpot || "-",
        groups: range(7).map((g) => ({ group: `Group ${g}`, amount: o[`g${g}_prize`] || "-", shares: o[`g${g}_winners`] || "-" })),
      };
    } catch (e) {
      return e as Error;
    }
  });
  return collect(raws, normalizeToto);
}

export function import4dCsv(text: string): NormalizeReport {
  const stop = bad(text, "sg_4d");
  if (stop) return stop;
  const raws: Array<FourDRaw | Error> = table(text, "sg_4d").objects.map((o, i) => {
    const label = `4D row ${i + 2}`;
    try {
      return {
        drawNumber: whole(o.draw_number ?? "", label, "draw_number"),
        date: sgDate(o.draw_date ?? "", label),
        first: o.first,
        second: o.second,
        third: o.third,
        starter: range(10).map((n) => o[`starter_${n}`] ?? "").filter((v) => v !== ""),
        consolation: range(10).map((n) => o[`consolation_${n}`] ?? "").filter((v) => v !== ""),
      };
    } catch (e) {
      return e as Error;
    }
  });
  return collect(raws, normalize4d);
}

export function importThaiCsv(text: string): NormalizeReport {
  const stop = bad(text, "th_glo");
  if (stop) return stop;
  const byDate = new Map<string, ThaiRaw>();
  const errors: string[] = [];
  table(text, "th_glo").objects.forEach((o, i) => {
    const label = `Thailand row ${i + 2}`;
    try {
      const date = o.draw_date ?? "";
      const tier = (o.tier ?? "").toLowerCase();
      if (!THAI_TIERS[tier]) throw new LotteryDataError(`${label}: unknown tier "${o.tier}"`);
      const draw = byDate.get(date) ?? { date, data: {} };
      const block = (draw.data[tier] ??= { price: o.prize_amount || undefined, number: [] });
      block.number!.push({ round: whole(o.position ?? "", label, "position"), value: o.number ?? "" });
      byDate.set(date, draw);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "unknown error");
    }
  });
  const out = normalizeAll([...byDate.values()], normalizeThai);
  return { draws: out.draws, errors: [...errors, ...out.errors] };
}

function collect<T>(raws: Array<T | Error>, fn: Parameters<typeof normalizeAll<T>>[1]): NormalizeReport {
  const ok = raws.filter((r): r is T => !(r instanceof Error));
  const out = normalizeAll(ok, fn);
  return { draws: out.draws, errors: [...raws.filter((r): r is Error => r instanceof Error).map((e) => e.message), ...out.errors] };
}

export function importCsv(game: CsvGame, text: string): NormalizeReport {
  return game === "sg_toto" ? importTotoCsv(text) : game === "sg_4d" ? import4dCsv(text) : importThaiCsv(text);
}

const q = (v: string): string => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCsv = (rows: string[][]): string => rows.map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";
