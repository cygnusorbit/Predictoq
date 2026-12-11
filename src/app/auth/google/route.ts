import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { googleAuthUrl, pkceChallenge, providerReady, randomToken } from "@/lib/auth/providers";
import { readSecret, signData } from "@/lib/auth/session";
import { cookieOptions } from "@/lib/auth/sessionCookie";
import { getSettingValues } from "@/lib/settings";
import { googleRedirectUri, OAUTH_COOKIE, oauthKey } from "@/lib/auth/googleFlow";


/** Starts Google sign-in: state, nonce and the PKCE verifier go into a short signed cookie, then off to Google. */
export async function GET(req: NextRequest): Promise<never> {
  const secret = readSecret();
  if (!secret || !providerReady("google", await getSettingValues(), process.env)) redirect("/login?error=provider");
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken(48);
  const next = req.nextUrl.searchParams.get("next") ?? "";
  (await cookies()).set(OAUTH_COOKIE, signData({ state, nonce, verifier, next, exp: Date.now() + 10 * 60 * 1000 }, oauthKey(secret)), cookieOptions(10 * 60));
  redirect(googleAuthUrl({ clientId: process.env.GOOGLE_CLIENT_ID ?? "", redirectUri: googleRedirectUri(), state, nonce, challenge: pkceChallenge(verifier) }));
}
