import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { singaporeParts } from "@/lib/lottery/picks";
import { lockTotoPicks, scoreTotoPicks } from "@/lib/lottery/picksStore";
import { SETTING_DEFS } from "@/lib/settingsDefs";

export type PicksPlan = { score: boolean; lock: boolean; draws: number; sets: number; schedule: string };

/** Settings the admin controls (Settings > Lottery > Lottery picks), falling back to the factory values. */
export async function loadPickSettings(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const def of SETTING_DEFS) if (def.key.startsWith("lottery.picks")) out[def.key] = def.factory;
  try {
    for (const r of await getDb().select().from(settings)) if (r.settingKey in out) out[r.settingKey] = r.value;
  } catch {
    // Settings table missing: factory values apply.
  }
  return out;
}

/** What today's run should do, from the admin settings. "weekly" locks lists on Mondays, Singapore time. */
export function planPicksRun(values: Record<string, string>, now: Date): PicksPlan {
  const schedule = values["lottery.picksSchedule"] ?? "daily";
  const draws = Number(values["lottery.picksDraws"] ?? "2");
  const sets = Number(values["lottery.picksSets"] ?? "3");
  if (schedule === "off") return { score: false, lock: false, draws, sets, schedule };
  const monday = new Date(`${singaporeParts(now).date}T00:00:00Z`).getUTCDay() === 1;
  return { score: true, lock: schedule === "daily" || (schedule === "weekly" && monday), draws, sets, schedule };
}

/** One line for the daily note. Never throws: a problem here must not hide the data collection result. */
export async function runPicksJob(now: Date = new Date()): Promise<string> {
  try {
    const plan = planPicksRun(await loadPickSettings(), now);
    if (!plan.score && !plan.lock) return "Lottery picks: off (Settings > Lottery > Lottery picks).";
    const scored = await scoreTotoPicks(now);
    if (!plan.lock) return `Lottery picks: scored ${scored}; no new lists today (${plan.schedule}).`;
    const report = await lockTotoPicks({ draws: plan.draws, sets: plan.sets, now });
    const locked = report.locked.length > 0 ? `locked ${plan.sets} per draw for ${report.locked.join(", ")}` : "nothing new to lock";
    return `Lottery picks: scored ${scored}; ${locked}.`;
  } catch (e) {
    return `Lottery picks: failed. ${e instanceof Error ? e.message : String(e)}`;
  }
}
