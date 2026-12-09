import { lotteryAccess } from "@/lib/lottery/access";
import { getDrawRange, searchFourD } from "@/lib/lottery/read";
import { countByTier, defaultSearchPeriod, fourDExpected, monthEnd, otherOrders } from "@/lib/lottery/view";

export const dynamic = "force-dynamic";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const number = new URL(request.url).searchParams.get("n") ?? "";
  if (!/^\d{4}$/.test(number)) return Response.json({ status: "bad-number" }, { status: 400 });
  const orders = otherOrders(number);
  const span = await getDrawRange("sg_4d");
  if (!span) return Response.json({ status: "no-data" }, { status: 404 });
  const params = new URL(request.url).searchParams;
  const fallback = defaultSearchPeriod(span.to);
  const fromMonth = params.get("from") ?? fallback.from;
  const toMonth = params.get("to") ?? fallback.to;
  if (!MONTH.test(fromMonth) || !MONTH.test(toMonth) || fromMonth > toMonth) return Response.json({ status: "bad-range" }, { status: 400 });
  const found = await searchFourD([number, ...orders], { from: `${fromMonth}-01`, to: monthEnd(toMonth) });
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
      tiers: countByTier(same),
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
