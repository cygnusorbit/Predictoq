import { randomInt } from "node:crypto";
import { membersOnlyResponse } from "@/lib/auth/membersOnly";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { fourDGroup, gameFromParam, hasGames, isFourD } from "@/lib/lottery/countries";
import { cardFromTiers, spotRound } from "@/lib/lottery/play";
import { getDrawCount, getRecentDraws } from "@/lib/lottery/read";
import { PAGE_TIERS } from "@/lib/lottery/view";

export const dynamic = "force-dynamic";

/** Draws tried before giving up; a draw missing a top-three prize is skipped. */
const TRIES = 10;

/** Spot the real draw (Games page): one random stored draw plus three random cards of the same shape, shuffled. */
export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const signIn = await membersOnlyResponse("members.games");
  if (signIn) return signIn;
  const game = gameFromParam(new URL(request.url).searchParams.get("game") ?? "");
  if (!game || !isFourD(game) || !hasGames(game)) return Response.json({ status: "bad-game" }, { status: 400 });
  if ((await gameAccess(game)) === "off") return Response.json({ status: "off" }, { status: 404 });
  const total = await getDrawCount(game);
  if (total === 0) return Response.json({ status: "no-data" }, { status: 404 });
  const pick = (max: number): number => randomInt(max);
  for (let i = 0; i < TRIES; i++) {
    const [draw] = await getRecentDraws(game, 1, PAGE_TIERS[game], pick(total));
    const card = draw ? cardFromTiers(draw.tiers, fourDGroup(game)) : null;
    if (draw && card) {
      const round = spotRound(card, pick);
      return Response.json({ status: "ok", ...round, drawKey: draw.drawKey, drawDate: draw.drawDate }, { headers: { "cache-control": "no-store" } });
    }
  }
  return Response.json({ status: "no-data" }, { status: 404 });
}
