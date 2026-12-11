import { membersOnlyResponse } from "@/lib/auth/membersOnly";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { gameFromParam, isGoldGame } from "@/lib/lottery/countries";
import { searchGold } from "@/lib/lottery/goldSearch";
import { getDrawRange, getGoldDraws } from "@/lib/lottery/read";
import { defaultSearchPeriod, monthEnd } from "@/lib/lottery/view";

export const dynamic = "force-dynamic";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Past draws a 6-digit ticket (and a golden number, for 4D Jackpot Gold) would have won, with the chance-alone figures. */
export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const signIn = await membersOnlyResponse("members.search");
  if (signIn) return signIn;
  const params = new URL(request.url).searchParams;
  const game = gameFromParam(params.get("game") ?? "");
  if (!game || !isGoldGame(game)) return Response.json({ status: "bad-game" }, { status: 400 });
  if ((await gameAccess(game)) === "off") return Response.json({ status: "off" }, { status: 404 });
  const number = params.get("n") ?? "";
  if (!/^\d{6}$/.test(number)) return Response.json({ status: "bad-number" }, { status: 400 });
  const wantsGolden = game === "my_magnum_jackpot_gold";
  const golden = params.get("g");
  if (wantsGolden && (golden === null || !/^(0\d|1\d)$/.test(golden))) return Response.json({ status: "bad-golden" }, { status: 400 });
  const span = await getDrawRange(game);
  if (!span) return Response.json({ status: "no-data" }, { status: 404 });
  const fallback = defaultSearchPeriod(span.to);
  const fromMonth = params.get("from") ?? fallback.from;
  const toMonth = params.get("to") ?? fallback.to;
  if (!MONTH.test(fromMonth) || !MONTH.test(toMonth) || fromMonth > toMonth) return Response.json({ status: "bad-range" }, { status: 400 });
  const draws = await getGoldDraws(game, { from: `${fromMonth}-01`, to: monthEnd(toMonth) });
  if (!draws) return Response.json({ status: "no-data" }, { status: 404 });
  const found = searchGold(game, draws, number, wantsGolden ? golden : null);
  return Response.json({ status: "ok", number, golden: wantsGolden ? golden : null, ...found }, { headers: { "cache-control": "no-store" } });
}
