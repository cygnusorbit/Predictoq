import { membersOnlyResponse } from "@/lib/auth/membersOnly";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { fourDGroup, gameFromParam, isFourD } from "@/lib/lottery/countries";
import { getDrawRange, searchFourD } from "@/lib/lottery/read";
import { countByTier, defaultSearchPeriod, fourDExpected, monthEnd, otherOrders } from "@/lib/lottery/view";

export const dynamic = "force-dynamic";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const signIn = await membersOnlyResponse("members.search");
  if (signIn) return signIn;
  const params = new URL(request.url).searchParams;
  const number = params.get("n") ?? "";
  if (!/^\d{4}$/.test(number)) return Response.json({ status: "bad-number" }, { status: 400 });
  const game = gameFromParam(params.get("game") ?? "sg_4d");
  if (!game || !isFourD(game)) return Response.json({ status: "bad-game" }, { status: 400 });
  if ((await gameAccess(game)) === "off") return Response.json({ status: "off" }, { status: 404 });
  const orders = otherOrders(number);
  const span = await getDrawRange(game);
  if (!span) return Response.json({ status: "no-data" }, { status: 404 });
  const fallback = defaultSearchPeriod(span.to);
  const fromMonth = params.get("from") ?? fallback.from;
  const toMonth = params.get("to") ?? fallback.to;
  if (!MONTH.test(fromMonth) || !MONTH.test(toMonth) || fromMonth > toMonth) return Response.json({ status: "bad-range" }, { status: 400 });
  const found = await searchFourD(game, [number, ...orders], { from: `${fromMonth}-01`, to: monthEnd(toMonth) });
  if (!found) return Response.json({ status: "no-data" }, { status: 404 });
  const same = found.hits.filter((h) => h.value === number);
  const other = found.hits.filter((h) => h.value !== number);
  return Response.json(
    {
      status: "ok",
      number,
      draws: found.draws,
      prizes: found.prizes,
      expected: fourDExpected(found.prizes),
      total: same.length,
      tiers: countByTier(same, fourDGroup(game)),
      hits: same,
      order: {
        count: orders.length,
        total: other.length,
        expected: fourDExpected(found.prizes) * orders.length,
        counts: orders
          .map((n) => ({ number: n, count: other.filter((h) => h.value === n).length }))
          .sort((a, b) => b.count - a.count || a.number.localeCompare(b.number)),
        hits: other,
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
