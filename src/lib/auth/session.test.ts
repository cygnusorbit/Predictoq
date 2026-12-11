import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createLimiter } from "@/lib/auth/rateLimit";
import { signSession, verifySession } from "@/lib/auth/session";

const SECRET = "0123456789abcdef0123456789abcdef";

describe("session", () => {
  it("round-trips a valid token", () => {
    const token = signSession({ uid: 7, exp: 2_000_000 }, SECRET);
    expect(verifySession(token, SECRET, 1_000_000)).toEqual({ uid: 7, exp: 2_000_000 });
  });

  it("round-trips the session version and the remember flag", () => {
    const token = signSession({ uid: 7, exp: 2_000_000, v: 3, rem: true }, SECRET);
    expect(verifySession(token, SECRET, 1_000_000)).toEqual({ uid: 7, exp: 2_000_000, v: 3, rem: true });
  });

  it("rejects an expired token", () => {
    const token = signSession({ uid: 7, exp: 2_000_000 }, SECRET);
    expect(verifySession(token, SECRET, 2_000_000)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    const token = signSession({ uid: 7, exp: 2_000_000 }, "another-secret-another-secret-1234");
    expect(verifySession(token, SECRET, 1_000_000)).toBeNull();
  });

  it("rejects a tampered body", () => {
    const token = signSession({ uid: 7, exp: 2_000_000 }, SECRET);
    const [, sig] = token.split(".");
    const forged = `${Buffer.from(JSON.stringify({ uid: 1, exp: 2_000_000 })).toString("base64url")}.${sig}`;
    expect(verifySession(forged, SECRET, 1_000_000)).toBeNull();
  });

  it("rejects garbage", () => {
    expect(verifySession("", SECRET)).toBeNull();
    expect(verifySession("abc", SECRET)).toBeNull();
    expect(verifySession("a.b.c", SECRET)).toBeNull();
  });
});

describe("password", () => {
  it("accepts the right password and rejects a wrong one", () => {
    const stored = hashPassword("correct horse battery");
    expect(verifyPassword("correct horse battery", stored)).toBe(true);
    expect(verifyPassword("wrong horse battery", stored)).toBe(false);
  });

  it("uses a new salt every time", () => {
    expect(hashPassword("same password 123")).not.toBe(hashPassword("same password 123"));
  });

  it("rejects a malformed stored value", () => {
    expect(verifyPassword("x", "not-a-hash")).toBe(false);
  });
});

describe("rate limit", () => {
  it("blocks after the maximum and recovers after the window", () => {
    const limiter = createLimiter(3, 1000);
    expect(limiter.allow("a", 0)).toBe(true);
    expect(limiter.allow("a", 1)).toBe(true);
    expect(limiter.allow("a", 2)).toBe(true);
    expect(limiter.allow("a", 3)).toBe(false);
    expect(limiter.allow("b", 3)).toBe(true);
    expect(limiter.allow("a", 1500)).toBe(true);
  });
});
