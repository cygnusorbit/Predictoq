import { membersOnlyResponse } from "@/lib/auth/membersOnly";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { fourDGroup, gameFromParam, hasGames, isFourD } from "@/lib/lottery/countries";
import { parseNumberList, replaySummary } from "@/lib/lottery/play";
import { getDrawRange, searchFourD } from "@/lib/lottery/read";
import { monthEnd } from "@/lib/lottery/view";
import { getSettingValues } from "@/lib/settings";

export const dynamic = "force-dynamic";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Replay my list (Games page): every number in ?n=1234,5678 against the draws of one period, in one query. */
export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const signIn = await membersOnlyResponse("members.games");
  if (signIn) return signIn;
  const params = new URL(request.url).searchParams;
  const game = gameFromParam(params.get("game") ?? "");
  if (!game || !isFourD(game) || !hasGames(game)) return Response.json({ status: "bad-game" }, { status: 400 });
  if ((await gameAccess(game)) === "off") return Response.json({ status: "off" }, { status: 404 });
  const max = Number((await getSettingValues())["lottery.gamesReplayMax"]);
  const list = parseNumberList(params.get("n") ?? "", max);
  if (!list.ok) return Response.json({ status: list.error }, { status: 400 });
  const span = await getDrawRange(game);
  if (!span) return Response.json({ status: "no-data" }, { status: 404 });
  const fromMonth = params.get("from") ?? span.from.slice(0, 7);
  const toMonth = params.get("to") ?? span.to.slice(0, 7);
  if (!MONTH.test(fromMonth) || !MONTH.test(toMonth) || fromMonth > toMonth) return Response.json({ status: "bad-range" }, { status: 400 });
  const found = await searchFourD(game, list.numbers, { from: `${fromMonth}-01`, to: monthEnd(toMonth) });
  if (!found) return Response.json({ status: "no-data" }, { status: 404 });
  return Response.json({ status: "ok", ...replaySummary(list.numbers, found, fourDGroup(game)) }, { headers: { "cache-control": "no-store" } });
}
