import { describe, expect, it } from "vitest";
import { checkGoogleClaims, googleAuthUrl, jwtClaims, pkceChallenge, providerReady, verifyTelegram } from "@/lib/auth/providers";

const TOKEN = "123456:TEST-token-for-unit-tests";
// Hash computed independently (Python hmac) for these exact fields and token.
const signed = { id: "987654321", first_name: "Eddie", username: "eddie_test", auth_date: "1796900000", hash: "eed4cb6c093bc1eb2a20d23755f98e3c423d29f4cf65586f0d974e8d208cb837" };

describe("Telegram sign-in", () => {
  it("accepts a correctly signed, recent login", () => {
    expect(verifyTelegram(signed, TOKEN, 1796900000 + 60)).toEqual({ ok: true, identity: { provider: "telegram", providerUserId: "987654321", name: "Eddie" } });
  });
  it("refuses a changed field, a wrong token and an old login", () => {
    expect(verifyTelegram({ ...signed, id: "1" }, TOKEN, 1796900060)).toEqual({ ok: false, code: "hash" });
    expect(verifyTelegram(signed, "other:token", 1796900060)).toEqual({ ok: false, code: "hash" });
    expect(verifyTelegram(signed, TOKEN, 1796900000 + 86_401)).toEqual({ ok: false, code: "old" });
    expect(verifyTelegram({ ...signed, hash: "" }, TOKEN, 1796900060)).toEqual({ ok: false, code: "missing" });
  });
});

describe("Google sign-in", () => {
  const ok = { iss: "https://accounts.google.com", aud: "client-1", sub: "1234567890", exp: 2000, nonce: "n1", name: "Eddie Lee", email: "eddie@example.com" };
  it("accepts matching claims", () => {
    expect(checkGoogleClaims(ok, { clientId: "client-1", nonce: "n1", nowSec: 1000 })).toEqual({ ok: true, identity: { provider: "google", providerUserId: "1234567890", name: "Eddie Lee" } });
  });
  it("refuses another audience, an expired token, a wrong nonce and a wrong issuer", () => {
    expect(checkGoogleClaims({ ...ok, aud: "other" }, { clientId: "client-1", nonce: "n1", nowSec: 1000 })).toEqual({ ok: false, code: "audience" });
    expect(checkGoogleClaims(ok, { clientId: "client-1", nonce: "n1", nowSec: 3000 })).toEqual({ ok: false, code: "expired" });
    expect(checkGoogleClaims(ok, { clientId: "client-1", nonce: "n2", nowSec: 1000 })).toEqual({ ok: false, code: "nonce" });
    expect(checkGoogleClaims({ ...ok, iss: "https://evil.example" }, { clientId: "client-1", nonce: "n1", nowSec: 1000 })).toEqual({ ok: false, code: "claims" });
  });
  it("reads token claims and builds the PKCE sign-in address", () => {
    const body = Buffer.from(JSON.stringify({ sub: "x" })).toString("base64url");
    expect(jwtClaims(`h.${body}.s`)).toEqual({ sub: "x" });
    expect(jwtClaims("nope")).toBeNull();
    // RFC 7636 appendix B example.
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    const u = new URL(googleAuthUrl({ clientId: "c", redirectUri: "https://site.example/auth/google/callback", state: "s", nonce: "n", challenge: "ch" }));
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("redirect_uri")).toBe("https://site.example/auth/google/callback");
  });
});

describe("provider switches", () => {
  it("needs the Settings switch and the keys", () => {
    const env = { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_BOT_USERNAME: "bot", GOOGLE_CLIENT_ID: "c", GOOGLE_CLIENT_SECRET: "s", SITE_URL: "https://x" };
    expect(providerReady("telegram", { "login.telegram": "1" }, env)).toBe(true);
    expect(providerReady("telegram", { "login.telegram": "0" }, env)).toBe(false);
    expect(providerReady("google", { "login.google": "1" }, { ...env, SITE_URL: undefined })).toBe(false);
  });
});
