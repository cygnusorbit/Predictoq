/**
 * Sports Toto Malaysia vendor import format (checked by hand against official result pages, draws 6221/26 and 6222/26).
 * Pure code, no database. 5D and 6D lower prizes, 4D Jackpot and 4D Fireball are worked out from these numbers, so they are not collected.
 * Files: results (one row per winning number) and jackpots (one row per jackpot amount).
 */
import { parseCsv } from "@/lib/lottery/csvImport";

export type MyGame = "toto_4d" | "toto_5d" | "toto_6d" | "star_650" | "power_655" | "supreme_658";
type TierRule = { count: number; digits: number; max?: number; optional?: boolean; text?: boolean };

export const MY_SPEC: Record<MyGame, { label: string; tiers: Record<string, TierRule>; jackpots: string[] }> = {
  toto_4d: {
    label: "Toto 4D",
    tiers: { first: { count: 1, digits: 4 }, second: { count: 1, digits: 4 }, third: { count: 1, digits: 4 }, special: { count: 10, digits: 4 }, consolation: { count: 10, digits: 4 }, zodiac_sign: { count: 1, digits: 0, optional: true, text: true } },
    jackpots: ["jackpot_1", "jackpot_2"],
  },
  toto_5d: { label: "Toto 5D", tiers: { first: { count: 1, digits: 5 }, second: { count: 1, digits: 5 }, third: { count: 1, digits: 5 } }, jackpots: [] },
  toto_6d: { label: "Toto 6D", tiers: { first: { count: 1, digits: 6 } }, jackpots: [] },
  star_650: { label: "Star Toto 6/50", tiers: { main: { count: 6, digits: 2, max: 50 }, bonus: { count: 1, digits: 2, max: 50 } }, jackpots: ["jackpot_1", "jackpot_2"] },
  power_655: { label: "Power Toto 6/55", tiers: { main: { count: 6, digits: 2, max: 55 } }, jackpots: ["jackpot"] },
  supreme_658: { label: "Supreme Toto 6/58", tiers: { main: { count: 6, digits: 2, max: 58 } }, jackpots: ["jackpot"] },
};

export const MY_RESULT_HEADERS = ["game", "draw_number", "draw_date", "tier", "position", "number"];
export const MY_JACKPOT_HEADERS = ["game", "draw_number", "draw_date", "jackpot", "amount"];

export type MyDraw = { game: MyGame; drawNumber: string; drawDate: string; tiers: Record<string, string[]>; jackpots: Record<string, string> };
export type MyReport = { draws: MyDraw[]; errors: string[] };

const isGame = (g: string): g is MyGame => g in MY_SPEC;
const realDate = (iso: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(iso) && new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso;

function rowsOf(text: string, headers: string[], what: string, errors: string[]): Array<{ n: number; v: Record<string, string> }> {
  const rows = parseCsv(text);
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const missing = headers.filter((h) => !head.includes(h));
  if (missing.length > 0) {
    errors.push(`${what}: missing column(s) ${missing.join(", ")}. Start from the template.`);
    return [];
  }
  return rows.slice(1).map((r, i) => ({ n: i + 2, v: Object.fromEntries(head.map((h, j) => [h, (r[j] ?? "").trim()])) }));
}

/** Checks both files and returns the draws that pass every rule, plus every problem found (with row numbers). */
export function importMalaysia(resultsCsv: string, jackpotsCsv: string): MyReport {
  const errors: string[] = [];
  const draws = new Map<string, MyDraw>();
  const slots = new Map<string, Set<number>>();
  const ensure = (label: string, v: Record<string, string>): MyDraw | null => {
    const game = (v.game ?? "").toLowerCase();
    if (!isGame(game)) { errors.push(`${label}: unknown game "${v.game}"`); return null; }
    if (!/^\d{1,5}\/\d{2}$/.test(v.draw_number ?? "")) { errors.push(`${label}: draw_number must look like 6222/26, found "${v.draw_number}"`); return null; }
    if (!realDate(v.draw_date ?? "")) { errors.push(`${label}: draw_date must be YYYY-MM-DD, found "${v.draw_date}"`); return null; }
    const key = `${game}|${v.draw_number}`;
    const found = draws.get(key);
    if (found && found.drawDate !== v.draw_date) { errors.push(`${label}: ${v.draw_number} has two dates (${found.drawDate} and ${v.draw_date})`); return null; }
    if (found) return found;
    const fresh: MyDraw = { game, drawNumber: v.draw_number!, drawDate: v.draw_date!, tiers: {}, jackpots: {} };
    draws.set(key, fresh);
    return fresh;
  };

  for (const { n, v } of rowsOf(resultsCsv, MY_RESULT_HEADERS, "Results file", errors)) {
    const label = `Results row ${n}`;
    const d = ensure(label, v);
    if (!d) continue;
    const rule = MY_SPEC[d.game].tiers[(v.tier ?? "").toLowerCase()];
    if (!rule) { errors.push(`${label}: tier "${v.tier}" is not used by ${MY_SPEC[d.game].label}`); continue; }
    const tier = v.tier!.toLowerCase();
    const pos = Number(v.position);
    if (!/^\d+$/.test(v.position ?? "") || pos < 1 || pos > rule.count) { errors.push(`${label}: position must be 1 to ${rule.count}`); continue; }
    const num = v.number ?? "";
    if (rule.text) { if (num === "") { errors.push(`${label}: ${tier} is empty`); continue; } }
    else {
      if (!new RegExp(`^\\d{${rule.digits}}$`).test(num)) { errors.push(`${label}: ${tier} number must be exactly ${rule.digits} digits (keep leading zeros), found "${num}"`); continue; }
      if (rule.max !== undefined && (Number(num) < 1 || Number(num) > rule.max)) { errors.push(`${label}: ${tier} number must be 01 to ${rule.max}, found "${num}"`); continue; }
    }
    const slot = `${d.game}|${d.drawNumber}|${tier}|${pos}`;
    const used = slots.get(slot) ?? new Set<number>();
    if (used.has(pos)) { errors.push(`${label}: ${tier} position ${pos} is listed twice`); continue; }
    used.add(pos); slots.set(slot, used);
    (d.tiers[tier] ??= [])[pos - 1] = num;
  }

  for (const { n, v } of rowsOf(jackpotsCsv, MY_JACKPOT_HEADERS, "Jackpots file", errors)) {
    const label = `Jackpots row ${n}`;
    const d = ensure(label, v);
    if (!d) continue;
    const name = (v.jackpot ?? "").toLowerCase();
    if (!MY_SPEC[d.game].jackpots.includes(name)) { errors.push(`${label}: jackpot "${v.jackpot}" is not used by ${MY_SPEC[d.game].label}`); continue; }
    const amount = (v.amount ?? "").replace(/[,\sRM]/gi, "");
    if (!/^\d+(\.\d{1,2})?$/.test(amount)) { errors.push(`${label}: amount must be a number, found "${v.amount}"`); continue; }
    if (d.jackpots[name] !== undefined) { errors.push(`${label}: ${name} is listed twice`); continue; }
    d.jackpots[name] = Number(amount).toFixed(2);
  }

  const ok: MyDraw[] = [];
  for (const d of draws.values()) {
    const spec = MY_SPEC[d.game];
    const label = `${spec.label} ${d.drawNumber}`;
    const before = errors.length;
    for (const [tier, rule] of Object.entries(spec.tiers)) {
      const got = (d.tiers[tier] ?? []).filter((x) => x !== undefined && x !== "");
      if (got.length === 0 && rule.optional) continue;
      if (got.length !== rule.count) errors.push(`${label}: ${tier} needs ${rule.count} number(s), found ${got.length}`);
    }
    for (const j of spec.jackpots) if (d.jackpots[j] === undefined) errors.push(`${label}: jackpot ${j} is missing from the jackpots file`);
    const main = d.tiers.main ?? [];
    if (new Set(main).size !== main.length) errors.push(`${label}: a lotto number is repeated`);
    if (d.tiers.bonus?.[0] !== undefined && main.includes(d.tiers.bonus[0])) errors.push(`${label}: the bonus number repeats a main number`);
    if (errors.length === before) ok.push(d);
  }
  return { draws: ok, errors };
}

/** What the lower prizes are, worked out from the first prize (used to show results; never collected). */
export function fiveDLower(first: string): { fourth: string; fifth: string; sixth: string } {
  return { fourth: first.slice(1), fifth: first.slice(2), sixth: first.slice(3) };
}
