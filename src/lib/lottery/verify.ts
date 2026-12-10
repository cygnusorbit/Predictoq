/**
 * Verification of stored draws, per game. Pure code: it reads draws, it never changes them.
 * With one official source per game there is no second copy to compare, so the report says "single official source"
 * and lists draws to check by hand. What it can prove is internal: counts, digit lengths, repeated numbers,
 * draw-number gaps, date order and draw cadence.
 */
import { thaiRule, type ClassicGameCode, type GameCode } from "@/lib/lottery/normalize";

export type VDraw = { drawKey: string; drawDate: string; results: { tier: string; position: number; value: string }[] };
export type Check = { name: string; ok: boolean; detail: string };
export type Gap = { from: string; to: string; days: number };
export type Verification = {
  code: GameCode;
  draws: number;
  from: string | null;
  to: string | null;
  checks: Check[];
  gaps: Gap[];
  missingKeys: string[];
  handCheck: { drawKey: string; drawDate: string }[];
  source: string;
};

/** Expected count and digit length per tier. Starter is an even count of 2 to 20 (same rule as the importer). The Magnum games are checked by verifyMagnumGame in magnum.ts. */
const SHAPE: Record<ClassicGameCode, Record<string, { count: (n: number) => boolean; digits: number }>> = {
  sg_toto: { main: { count: (n) => n === 6, digits: 2 }, additional: { count: (n) => n === 1, digits: 2 } },
  sg_4d: {
    first: { count: (n) => n === 1, digits: 4 }, second: { count: (n) => n === 1, digits: 4 }, third: { count: (n) => n === 1, digits: 4 },
    starter: { count: (n) => n >= 2 && n <= 20 && n % 2 === 0, digits: 4 }, consolation: { count: (n) => n === 10, digits: 4 },
  },
  th_glo: {
    first: { count: (n) => n === 1, digits: 6 }, second: { count: (n) => n === 5, digits: 6 }, third: { count: (n) => n === 10, digits: 6 },
    fourth: { count: (n) => n === 50, digits: 6 }, fifth: { count: (n) => n === 100, digits: 6 },
    last2: { count: (n) => n === 1, digits: 2 }, last3f: { count: (n) => n === 2, digits: 3 }, last3b: { count: (n) => n === 2, digits: 3 }, near1: { count: (n) => n === 2, digits: 6 },
  },
};

/** Days between draws that look normal. Thailand draws on the 1st and 16th, so about 14 to 17 days. */
const CADENCE: Record<ClassicGameCode, { min: number; max: number }> = { sg_toto: { min: 0, max: 8 }, sg_4d: { min: 0, max: 8 }, th_glo: { min: 13, max: 17 } };
const SOURCE: Record<ClassicGameCode, string> = {
  sg_toto: "Single official source (Singapore Pools). No second copy to compare.",
  sg_4d: "Single official source (Singapore Pools). No second copy to compare.",
  th_glo: "Single official source (Government Lottery Office). No second copy to compare.",
};
const DAY = 86_400_000;
const days = (a: string, b: string): number => Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / DAY);

/** Newest, oldest and six draws spread between them, always the same ones for the same data, for checking by hand against the official page. */
export function handCheckSample(sorted: { drawKey: string; drawDate: string }[]): { drawKey: string; drawDate: string }[] {
  if (sorted.length <= 8) return sorted.slice().reverse();
  const picks = new Set<number>([0, sorted.length - 1]);
  for (let i = 1; i <= 6; i++) picks.add(Math.round((i * (sorted.length - 1)) / 7));
  return [...picks].sort((a, b) => b - a).map((i) => sorted[i]!);
}

export function verifyGame(code: ClassicGameCode, input: VDraw[]): Verification {
  const draws = input.map((d) => ({ ...d, drawDate: d.drawDate.slice(0, 10) })).sort((a, b) => (a.drawDate === b.drawDate ? a.drawKey.localeCompare(b.drawKey, undefined, { numeric: true }) : a.drawDate.localeCompare(b.drawDate)));
  const checks: Check[] = [];
  const shape = SHAPE[code];

  // 1. Counts and digit lengths per tier, and no repeated number where the game forbids it.
  const shapeProblems: string[] = [];
  for (const d of draws) {
    for (const [tier, base] of Object.entries(shape)) {
      const old = code === "th_glo" ? thaiRule(tier, d.drawDate) : undefined;
      const rule = old ? { count: (n: number) => n === old.count, digits: old.digits } : base;
      const rows = d.results.filter((r) => r.tier === tier);
      if (!rule.count(rows.length)) shapeProblems.push(`${d.drawKey}: ${tier} has ${rows.length}`);
      else if (rows.some((r) => !new RegExp(`^\\d{${rule.digits}}$`).test(r.value))) shapeProblems.push(`${d.drawKey}: ${tier} has a number of the wrong length`);
    }
    if (code === "sg_toto") {
      const all = d.results.filter((r) => r.tier === "main" || r.tier === "additional").map((r) => r.value);
      if (new Set(all).size !== all.length) shapeProblems.push(`${d.drawKey}: a TOTO number is repeated`);
    }
  }
  checks.push({ name: "Prize counts and digit lengths", ok: shapeProblems.length === 0, detail: shapeProblems.length === 0 ? `All ${draws.length} draws match the game's prize structure.` : `${shapeProblems.length} problem(s), first: ${shapeProblems.slice(0, 3).join("; ")}` });

  // 2. No draw stored twice.
  const keys = draws.map((d) => d.drawKey);
  const dupKeys = keys.length - new Set(keys).size;
  const dupDates = draws.length - new Set(draws.map((d) => d.drawDate)).size;
  const dupOk = dupKeys === 0 && (code === "th_glo" ? dupDates === 0 : true);
  checks.push({ name: "No draw stored twice", ok: dupOk, detail: dupOk ? "Every draw key is unique." : `${dupKeys} repeated draw key(s), ${dupDates} repeated date(s).` });

  // 3. Singapore: draw numbers run without a hole, and a higher number is a later date.
  let missingKeys: string[] = [];
  if (code !== "th_glo") {
    const nums = keys.map(Number);
    if (nums.every(Number.isInteger) && nums.length > 0) {
      const have = new Set(nums);
      for (let n = Math.min(...nums); n <= Math.max(...nums); n++) if (!have.has(n)) missingKeys.push(String(n));
      checks.push({ name: "Draw numbers have no holes", ok: missingKeys.length === 0, detail: missingKeys.length === 0 ? `Numbers ${Math.min(...nums)} to ${Math.max(...nums)} are all present.` : `${missingKeys.length} number(s) missing, first: ${missingKeys.slice(0, 5).join(", ")}.` });
      const backwards = draws.filter((d, i) => i > 0 && Number(d.drawKey) <= Number(draws[i - 1]!.drawKey)).length;
      checks.push({ name: "Draw numbers follow the dates", ok: backwards === 0, detail: backwards === 0 ? "A later date always has a higher draw number." : `${backwards} draw(s) out of order.` });
    } else missingKeys = [];
  }

  // 4. Cadence: dates too close or too far apart. Reported for a human to look at, not treated as an error.
  const gaps: Gap[] = [];
  for (let i = 1; i < draws.length; i++) {
    const n = days(draws[i - 1]!.drawDate, draws[i]!.drawDate);
    if (n > CADENCE[code].max || n < CADENCE[code].min) gaps.push({ from: draws[i - 1]!.drawDate, to: draws[i]!.drawDate, days: n });
  }
  checks.push({ name: "Draw dates follow the usual rhythm", ok: gaps.length === 0, detail: gaps.length === 0 ? "No unusual gaps." : `${gaps.length} unusual gap(s) listed below. These can be real (holiday shifts, suspensions). Check each against the official calendar.` });

  return { code, draws: draws.length, from: draws[0]?.drawDate ?? null, to: draws[draws.length - 1]?.drawDate ?? null, checks, gaps, missingKeys, handCheck: handCheckSample(draws), source: SOURCE[code] };
}

/** True when nothing failed that can only be a data error. Cadence gaps alone are not a failure. */
export const passes = (v: Verification): boolean => v.checks.filter((c) => !c.name.startsWith("Draw dates")).every((c) => c.ok);
