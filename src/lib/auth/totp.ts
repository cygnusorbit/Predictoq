import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Time-based one-time passwords (RFC 6238, HMAC-SHA1, 6 digits, 30 second steps),
// the format every authenticator app understands. No outside library.

export const STEP_SECONDS = 30;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET.charAt((value << (5 - bits)) & 31);
  return out;
}

export function base32Decode(text: string): Uint8Array | null {
  const clean = text.replace(/[\s=-]/g, "").toUpperCase();
  if (clean.length === 0) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

/** A new random secret: 20 bytes, shown to the person as 32 letters and digits. */
export function generateSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(secret: Uint8Array, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", secret).update(msg).digest();
  const offset = (mac[mac.length - 1] ?? 0) & 15;
  const code =
    (((mac[offset] ?? 0) & 127) << 24) |
    (((mac[offset + 1] ?? 0) & 255) << 16) |
    (((mac[offset + 2] ?? 0) & 255) << 8) |
    ((mac[offset + 3] ?? 0) & 255);
  return String(code % 1_000_000).padStart(6, "0");
}

export function stepAt(nowMs: number): number {
  return Math.floor(nowMs / 1000 / STEP_SECONDS);
}

/**
 * Checks a 6-digit code against the secret, allowing one step either side for clock drift.
 * Returns the step that matched, or null. A step at or below `lastStep` is refused, so one code cannot be used twice.
 */
export function verifyTotp(secretBase32: string, code: string, nowMs: number, lastStep: number | null = null): number | null {
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return null;
  const secret = base32Decode(secretBase32);
  if (!secret) return null;
  const now = stepAt(nowMs);
  for (const step of [now, now - 1, now + 1]) {
    if (step < 0) continue;
    if (lastStep !== null && step <= lastStep) continue;
    const expected = Buffer.from(hotp(secret, step));
    const given = Buffer.from(digits);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return step;
  }
  return null;
}

export function otpauthUri(email: string, secretBase32: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

// The secret is stored encrypted (AES-256-GCM) with a key made from the server's SESSION_SECRET,
// so a copy of the database alone is not enough to produce codes.
function keyFrom(serverSecret: string): Buffer {
  return createHash("sha256").update(`totp-storage:${serverSecret}`).digest();
}

export function encryptSecret(secretBase32: string, serverSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(serverSecret), iv);
  const data = Buffer.concat([cipher.update(secretBase32, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(stored: string, serverSecret: string): string | null {
  const parts = stored.split(".");
  if (parts.length !== 3) return null;
  try {
    const [iv, tag, data] = parts.map((p) => Buffer.from(p, "base64url")) as [Buffer, Buffer, Buffer];
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(serverSecret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// Recovery codes: ten letters and digits shown as two groups of five. Only a hash is stored.
const RECOVERY_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = Array.from(randomBytes(10), (b) => RECOVERY_CHARS.charAt(b % RECOVERY_CHARS.length)).join("");
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return codes;
}

function normalizeRecovery(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(`recovery:${normalizeRecovery(code)}`).digest("hex");
}

/** The hashes that remain after using `code`, or null when the code matches none of them. */
export function consumeRecoveryCode(code: string, hashes: string[]): string[] | null {
  const norm = normalizeRecovery(code);
  if (norm.length !== 10) return null;
  const wanted = hashRecoveryCode(norm);
  const index = hashes.indexOf(wanted);
  if (index < 0) return null;
  return hashes.filter((_, i) => i !== index);
}

export type Factor = { kind: "totp"; step: number } | { kind: "recovery"; hashes: string[] };

/**
 * Checks what the person typed as their second step: an authenticator code, or one of their recovery codes.
 * Pure: it returns what should be saved (the used step, or the remaining recovery hashes) and changes nothing.
 */
export function evaluateFactor(
  row: { totpSecret: string | null; totpLastStep: number | null; recoveryHashes: string | null },
  input: string,
  serverSecret: string,
  nowMs: number = Date.now(),
): Factor | null {
  const text = input.trim();
  if (text.length === 0 || text.length > 40) return null;
  if (/^\d[\d\s]*$/.test(text)) {
    if (!row.totpSecret) return null;
    const secret = decryptSecret(row.totpSecret, serverSecret);
    if (!secret) return null;
    const step = verifyTotp(secret, text, nowMs, row.totpLastStep);
    return step === null ? null : { kind: "totp", step };
  }
  let hashes: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.recoveryHashes ?? "[]");
    if (Array.isArray(parsed)) hashes = parsed.filter((h): h is string => typeof h === "string");
  } catch {
    return null;
  }
  const rest = consumeRecoveryCode(text, hashes);
  return rest === null ? null : { kind: "recovery", hashes: rest };
}
