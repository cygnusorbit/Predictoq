import { isAssetKind } from "@/lib/brandAsset";
import { getAsset } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ kind: string }> };

/** Serves the active logo or icon. `?id=` shows an older version (used by the admin Theme page). */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { kind } = await ctx.params;
  if (!isAssetKind(kind)) return new Response("Not found", { status: 404 });
  const idParam = new URL(request.url).searchParams.get("id");
  const id = idParam !== null && /^\d+$/.test(idParam) ? Number(idParam) : undefined;
  let asset: Awaited<ReturnType<typeof getAsset>> = null;
  try {
    asset = await getAsset(kind, id);
  } catch {
    asset = null;
  }
  if (!asset) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.mime,
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
