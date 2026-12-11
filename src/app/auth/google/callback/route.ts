import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { writeAudit } from "@/lib/audit";
import { finishProviderSignIn } from "@/lib/auth/join";
import { checkGoogleClaims, jwtClaims, providerReady } from "@/lib/auth/providers";
import { readSecret, verifyData } from "@/lib/auth/session";
import { getSettingValues } from "@/lib/settings";
import { googleRedirectUri, OAUTH_COOKIE, oauthKey } from "@/lib/auth/googleFlow";

type Pending = { state: string; nonce: string; verifier: string; next: string; exp: number };

/** Google sends the browser back here. The code is exchanged with Google directly (server to server, HTTPS). */
export async function GET(req: NextRequest): Promise<never> {
  const secret = readSecret();
  if (!secret || !providerReady("google", await getSettingValues(), process.env)) redirect("/login?error=provider");
  const jar = await cookies();
  const raw = jar.get(OAUTH_COOKIE)?.value;
  jar.delete(OAUTH_COOKIE);
  const pending = raw ? (verifyData(raw, oauthKey(secret)) as Pending | null) : null;
  const q = req.nextUrl.searchParams;
  if (!pending || pending.exp < Date.now() || q.get("state") !== pending.state || !q.get("code")) redirect("/login?error=google");
  let idToken = "";
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: q.get("code") ?? "",
        client_id: process.env.GOOGLE_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        redirect_uri: googleRedirectUri(),
        grant_type: "authorization_code",
        code_verifier: pending.verifier,
      }),
      cache: "no-store",
    });
    const body = (await res.json()) as { id_token?: string };
    idToken = res.ok && typeof body.id_token === "string" ? body.id_token : "";
  } catch {
    idToken = "";
  }
  const r = checkGoogleClaims(jwtClaims(idToken), { clientId: process.env.GOOGLE_CLIENT_ID ?? "", nonce: pending.nonce, nowSec: Math.floor(Date.now() / 1000) });
  if (!r.ok) {
    await writeAudit("google:?", "login_failed", "", r.code);
    redirect("/login?error=google");
  }
  redirect(await finishProviderSignIn(r.identity, pending.next));
}
