"use server";

import { getCurrentMember } from "@/lib/auth/member";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { createBot, deleteBot, lockEntry, saveProfile, setBotActive, type EntryKind } from "@/lib/lottery/gamesStore";
import { isCallGame } from "@/lib/lottery/predict";

/** What the calling games tell the page. `error` is a short code the page turns into text. */
export type GameActionResult = { ok: true } | { ok: false; error: string };

const FAILED: GameActionResult = { ok: false, error: "failed" };

/** Every action needs a signed-in member and a game that is on. Visitors get "signin". */
async function allowed(game: string): Promise<{ id: number } | GameActionResult> {
  const member = await getCurrentMember();
  if (!member) return { ok: false, error: "signin" };
  if (!isCallGame(game)) return { ok: false, error: "bad-game" };
  if ((await lotteryAccess()) === "off" || (await gameAccess(game)) === "off") return { ok: false, error: "closed" };
  return { id: member.id };
}

const isDenied = (x: { id: number } | GameActionResult): x is GameActionResult => "ok" in x;

async function lock(kind: EntryKind, game: string, drawDate: string, calls: unknown): Promise<GameActionResult> {
  const who = await allowed(game);
  if (isDenied(who)) return who;
  try {
    const res = await lockEntry({ userId: who.id, game, kind, drawDate: String(drawDate), calls });
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  } catch {
    return FAILED;
  }
}

/** Call the Next Draw: locks five numbers. */
export async function lockNextDraw(game: string, drawDate: string, numbers: unknown): Promise<GameActionResult> {
  return lock("next_draw", game, drawDate, numbers);
}

/** Digit Forecast: locks one to four calls on the next first prize. */
export async function lockDigitCalls(game: string, drawDate: string, calls: unknown): Promise<GameActionResult> {
  return lock("digit", game, drawDate, calls);
}

export async function createMyBot(game: string, name: string, strategy: string, param: string): Promise<GameActionResult> {
  const who = await allowed(game);
  if (isDenied(who)) return who;
  try {
    const res = await createBot({ userId: who.id, game, name: String(name), strategy: String(strategy), param: param ? String(param) : null });
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  } catch {
    return FAILED;
  }
}

export async function toggleMyBot(game: string, botId: number, active: boolean): Promise<GameActionResult> {
  const who = await allowed(game);
  if (isDenied(who)) return who;
  try {
    return (await setBotActive(who.id, Number(botId), Boolean(active))) ? { ok: true } : FAILED;
  } catch {
    return FAILED;
  }
}

export async function removeMyBot(game: string, botId: number): Promise<GameActionResult> {
  const who = await allowed(game);
  if (isDenied(who)) return who;
  try {
    return (await deleteBot(who.id, Number(botId))) ? { ok: true } : FAILED;
  } catch {
    return FAILED;
  }
}

/** League name and the opt-in switch. Nobody is listed until they turn it on. */
export async function saveLeagueProfile(game: string, name: string, show: boolean): Promise<GameActionResult> {
  const who = await allowed(game);
  if (isDenied(who)) return who;
  try {
    const res = await saveProfile(who.id, String(name), Boolean(show));
    return res.ok ? { ok: true } : { ok: false, error: res.error };
  } catch {
    return FAILED;
  }
}
