import { lotteryAccess } from "@/lib/lottery/access";
import { searchFourD } from "@/lib/lottery/read";
import { countByTier, fourDExpected, otherOrders } from "@/lib/lottery/view";

export const dynamic = "force-dynamic";

const SHOWN = 100;

export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const number = new URL(request.url).searchParams.get("n") ?? "";
  if (!/^\d{4}$/.test(number)) return Response.json({ status: "bad-number" }, { status: 400 });
  const orders = otherOrders(number);
  const found = await searchFourD([number, ...orders]);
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
      hits: same.slice(0, SHOWN),
      order: {
        count: orders.length,
        total: other.length,
        expected: fourDExpected(found.prizes) * orders.length,
        counts: orders
          .map((n) => ({ number: n, count: other.filter((h) => h.value === n).length }))
          .sort((a, b) => b.count - a.count || a.number.localeCompare(b.number)),
        hits: other.slice(0, SHOWN),
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
