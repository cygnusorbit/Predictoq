import { lotteryAccess } from "@/lib/lottery/access";
import { searchThai, searchToto } from "@/lib/lottery/read";
import { parseTotoNumbers, thaiExpected, thaiTiersFor, totoExpected } from "@/lib/lottery/view";

export const dynamic = "force-dynamic";

/** Number search for TOTO (n = comma list of 1-49) and Thailand (n = 2, 3 or 6 digits). */
export async function GET(request: Request): Promise<Response> {
  if ((await lotteryAccess()) === "off") return Response.json({ status: "off" }, { status: 404 });
  const params = new URL(request.url).searchParams;
  const game = params.get("game");
  const n = params.get("n") ?? "";
  if (game === "sg_toto") {
    const values = parseTotoNumbers(n.split(","));
    if (!values) return Response.json({ status: "bad-number" }, { status: 400 });
    const found = await searchToto(values);
    if (!found) return Response.json({ status: "no-data" }, { status: 404 });
    return Response.json({ status: "ok", game, number: values.join(" "), count: values.length, draws: found.draws, expected: totoExpected(found.draws, values.length), hits: found.hits });
  }
  if (game === "th_glo") {
    if (!/^\d+$/.test(n) || !thaiTiersFor(n.length)) return Response.json({ status: "bad-number" }, { status: 400 });
    const found = await searchThai(n);
    if (!found) return Response.json({ status: "no-data" }, { status: 404 });
    return Response.json({ status: "ok", game, number: n, count: n.length, draws: found.draws, expected: thaiExpected(found.draws, n.length), perDraw: thaiTiersFor(n.length)?.perDraw ?? 0, hits: found.hits });
  }
  return Response.json({ status: "bad-game" }, { status: 400 });
}
