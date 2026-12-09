/**
 * Data-only pick lists for Singapore TOTO. Pure functions, no database.
 * Each of the 49 numbers gets three measures compared with what chance gives: how often it was drawn,
 * how long it has been absent against its average gap, and how often it repeated in the very next draw.
 * The top candidates are sampled with a seeded random step, so lists differ but the same seed gives the same list.
 * Nothing here can raise anyone's chance of winning. Every draw is random and independent.
 */

export const TOTO_MAX = 49;
export const TOTO_PICK = 6;
/** Fewer draws than this and the measures say too little to rank anything. */
export const MIN_HISTORY_DRAWS = 50;
/** Candidates considered per list, as a multiple of the list size (project spec: three times). */
export const CANDIDATE_FACTOR = 3;

export type Weights = { frequency: number; gap: number; repeat: number };
export const EQUAL_WEIGHTS: Weights = { frequency: 1, gap: 1, repeat: 1 };

export type NumberStat = {
  n: number;
  count: number;
  expected: number;
  /** Draws since this number last appeared (0 means it was in the latest draw). */
  gap: number;
  avgGap: number;
  repeats: number;
  repeatChances: number;
  freqScore: number;
  gapScore: number;
  repeatScore: number;
  score: number;
};

const P = TOTO_PICK / TOTO_MAX;

const clamp = (v: number, limit: number): number => Math.max(-limit, Math.min(limit, v));

/** `history` holds each draw's six main numbers, oldest draw first. */
export function numberStats(history: number[][], weights: Weights = EQUAL_WEIGHTS): NumberStat[] {
  const draws = history.length;
  const expected = draws * P;
  const sd = Math.sqrt(draws * P * (1 - P));
  const stats: NumberStat[] = [];
  for (let n = 1; n <= TOTO_MAX; n++) {
    let count = 0;
    let last = -1;
    let repeats = 0;
    let repeatChances = 0;
    for (let i = 0; i < draws; i++) {
      const here = history[i]!.includes(n);
      if (here) {
        count++;
        last = i;
        if (i < draws - 1) {
          repeatChances++;
          if (history[i + 1]!.includes(n)) repeats++;
        }
      }
    }
    const gap = last < 0 ? draws : draws - 1 - last;
    const avgGap = count > 0 ? draws / count : draws;
    const freqScore = sd > 0 ? (count - expected) / sd : 0;
    const gapScore = clamp(gap / avgGap - 1, 3);
    const repeatSd = Math.sqrt(repeatChances * P * (1 - P));
    const repeatScore = repeatSd > 0 ? (repeats - repeatChances * P) / repeatSd : 0;
    const score = weights.frequency * freqScore + weights.gap * gapScore + weights.repeat * repeatScore;
    stats.push({ n, count, expected, gap, avgGap, repeats, repeatChances, freqScore, gapScore, repeatScore, score });
  }
  return stats;
}

/** Small seeded random generator, so a list can be rebuilt from its seed. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type GeneratedSet = { numbers: string[]; reason: string };

const pad = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** Weighted draw of `size` distinct items; earlier (higher ranked) candidates weigh more. */
function sampleCandidates(candidates: NumberStat[], size: number, rand: () => number): NumberStat[] {
  const pool = [...candidates];
  const chosen: NumberStat[] = [];
  while (chosen.length < size && pool.length > 0) {
    const weights = pool.map((_, i) => pool.length - i);
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) {
      r -= weights[idx]!;
      if (r < 0) break;
    }
    chosen.push(pool.splice(idx, 1)[0]!);
  }
  return chosen;
}

export type GenerateOptions = { sets: number; seed: string; weights?: Weights };

export function generateTotoSets(history: number[][], opts: GenerateOptions): GeneratedSet[] {
  if (history.length < MIN_HISTORY_DRAWS) {
    throw new Error(`Need at least ${MIN_HISTORY_DRAWS} draws to make a list, have ${history.length}.`);
  }
  const stats = numberStats(history, opts.weights);
  const ranked = [...stats].sort((a, b) => b.score - a.score || a.n - b.n);
  const candidates = ranked.slice(0, TOTO_PICK * CANDIDATE_FACTOR);
  const seen = new Set<string>();
  const out: GeneratedSet[] = [];
  for (let s = 0; s < opts.sets; s++) {
    let picked: NumberStat[] = [];
    let key = "";
    for (let attempt = 0; attempt < 60; attempt++) {
      const rand = seededRandom(`${opts.seed}|${s}|${attempt}`);
      picked = sampleCandidates(candidates, TOTO_PICK, rand).sort((a, b) => a.n - b.n);
      key = picked.map((p) => p.n).join(" ");
      if (!seen.has(key)) break;
    }
    seen.add(key);
    const detail = picked.map((p) => `${pad(p.n)} drawn ${p.count} (chance ${p.expected.toFixed(1)})`).join(", ");
    out.push({
      numbers: picked.map((p) => pad(p.n)),
      reason: `Data only. Sampled from the ${candidates.length} numbers that scored highest on how often drawn, gap since last drawn and next-draw repeats over ${history.length} draws. ${detail}.`,
    });
  }
  return out;
}

// ---- Which draws to make lists for ----

/** TOTO is drawn on Monday and Thursday evenings, Singapore time. */
const TOTO_DAYS = new Set([1, 4]);
/** A list for today's draw is only made before this Singapore hour, so it is always locked before the draw. */
export const LAST_HOUR_FOR_TODAY = 12;

export function singaporeParts(now: Date): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Singapore", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

/** The next `count` TOTO draw dates that can still be locked ahead of the draw. */
export function upcomingTotoDates(now: Date, count: number): string[] {
  const sg = singaporeParts(now);
  const out: string[] = [];
  const day = new Date(`${sg.date}T00:00:00Z`);
  for (let i = 0; i < 40 && out.length < count; i++) {
    const iso = day.toISOString().slice(0, 10);
    const isToday = i === 0;
    if (TOTO_DAYS.has(day.getUTCDay()) && (!isToday || sg.hour < LAST_HOUR_FOR_TODAY)) out.push(iso);
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}
