import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { writeAudit } from "@/lib/audit";
import { finishProviderSignIn } from "@/lib/auth/join";
import { providerReady, verifyTelegram } from "@/lib/auth/providers";
import { createLimiter } from "@/lib/auth/rateLimit";
import { getSettingValues } from "@/lib/settings";

const limiter = createLimiter(20, 15 * 60 * 1000);

/** Telegram Login Widget sends the browser here with the signed login fields (data-auth-url). */
export async function GET(req: NextRequest): Promise<never> {
  if (!providerReady("telegram", await getSettingValues(), process.env)) redirect("/login?error=provider");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!limiter.allow(`tg:${ip}`)) redirect("/login?error=wait");
  const params = Object.fromEntries(req.nextUrl.searchParams.entries());
  const next = params.next ?? null;
  const r = verifyTelegram(params, process.env.TELEGRAM_BOT_TOKEN ?? "", Math.floor(Date.now() / 1000));
  if (!r.ok) {
    await writeAudit(`telegram:${params.id ?? "?"}`, "login_failed", "", r.code);
    redirect("/login?error=telegram");
  }
  redirect(await finishProviderSignIn(r.identity, next));
}
