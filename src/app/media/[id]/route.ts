import { getMediaFile } from "@/lib/media/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * A picture from Settings > Website > Media. A picture never changes under its number (a new upload gets a new one),
 * so browsers may keep it for a year. SVG gets the same locked-down headers as the brand logo.
 */
export async function GET(_request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return new Response("Not found", { status: 404 });
  let file: Awaited<ReturnType<typeof getMediaFile>> = null;
  try {
    file = await getMediaFile(Number(id));
  } catch {
    file = null;
  }
  if (!file) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
