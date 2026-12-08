import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  decryptSecret,
  encryptSecret,
  evaluateFactor,
  generateRecoveryCodes,
  generateSecret,
  hashRecoveryCode,
  hotp,
  otpauthUri,
  stepAt,
  consumeRecoveryCode,
  verifyTotp,
} from "@/lib/auth/totp";

// RFC 6238 test secret: ASCII "12345678901234567890".
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const SERVER = "0123456789abcdef0123456789abcdef";

describe("totp codes", () => {
  it("matches the RFC 6238 test values", () => {
    expect(base32Encode(Buffer.from("12345678901234567890"))).toBe(RFC_SECRET);
    const raw = base32Decode(RFC_SECRET)!;
    const expected: [number, string][] = [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"]];
    for (const [t, code] of expected) expect(hotp(raw, Math.floor(t / 30))).toBe(code);
  });

  it("accepts the current code, with spaces, and one step of clock drift", () => {
    expect(verifyTotp(RFC_SECRET, "287082", 59_000)).toBe(stepAt(59_000));
    expect(verifyTotp(RFC_SECRET, "287 082", 59_000)).toBe(stepAt(59_000));
    expect(verifyTotp(RFC_SECRET, "287082", 89_000)).not.toBeNull();
  });

  it("refuses a late, reused, short or non-numeric code", () => {
    expect(verifyTotp(RFC_SECRET, "287082", 149_000)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "287082", 59_000, stepAt(59_000))).toBeNull();
    expect(verifyTotp(RFC_SECRET, "12345", 59_000)).toBeNull();
    expect(verifyTotp(RFC_SECRET, "abcdef", 59_000)).toBeNull();
  });

  it("makes a 32 letter secret and an authenticator link", () => {
    const s = generateSecret();
    expect(s).toHaveLength(32);
    expect(otpauthUri("a@b.co", s, "Predictoq")).toContain("issuer=Predictoq");
  });
});

describe("stored secret", () => {
  it("round-trips, and fails with another key or a changed value", () => {
    const s = generateSecret();
    const stored = encryptSecret(s, SERVER);
    expect(decryptSecret(stored, SERVER)).toBe(s);
    expect(decryptSecret(stored, `${SERVER}x`)).toBeNull();
    expect(decryptSecret(`${stored.slice(0, -2)}AA`, SERVER)).toBeNull();
  });
});

describe("recovery codes", () => {
  it("makes 8 different codes and accepts each only once", () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(8);
    const hashes = codes.map(hashRecoveryCode);
    const left = consumeRecoveryCode(codes[2]!.toUpperCase(), hashes);
    expect(left).toHaveLength(7);
    expect(consumeRecoveryCode(codes[2]!, left!)).toBeNull();
  });
});

describe("evaluateFactor", () => {
  const secret = generateSecret();
  const codes = generateRecoveryCodes();
  const now = 1_700_000_000_000;
  const row = { totpSecret: encryptSecret(secret, SERVER), totpLastStep: null, recoveryHashes: JSON.stringify(codes.map(hashRecoveryCode)) };

  it("takes an authenticator code once", () => {
    const code = hotp(base32Decode(secret)!, stepAt(now));
    expect(evaluateFactor(row, code, SERVER, now)).toEqual({ kind: "totp", step: stepAt(now) });
    expect(evaluateFactor({ ...row, totpLastStep: stepAt(now) }, code, SERVER, now)).toBeNull();
  });

  it("takes a recovery code and reports what is left", () => {
    const result = evaluateFactor(row, codes[0]!, SERVER, now);
    expect(result?.kind).toBe("recovery");
    if (result?.kind === "recovery") expect(result.hashes).toHaveLength(7);
  });

  it("refuses empty, huge, broken-data and wrong-key input", () => {
    expect(evaluateFactor(row, "", SERVER, now)).toBeNull();
    expect(evaluateFactor(row, "x".repeat(60), SERVER, now)).toBeNull();
    expect(evaluateFactor({ ...row, recoveryHashes: "not json" }, codes[0]!, SERVER, now)).toBeNull();
    expect(evaluateFactor({ ...row, totpSecret: null }, "123456", SERVER, now)).toBeNull();
    expect(evaluateFactor(row, "123456", "another-server-secret-another-1234", now)).toBeNull();
  });
});
