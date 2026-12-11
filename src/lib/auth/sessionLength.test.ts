import { describe, expect, it } from "vitest";
import { keptSessionAllowed, loginDetail, rememberAllowed, sessionCurrent, sessionMinutes } from "@/lib/auth/sessionLength";
import { findDef } from "@/lib/settingsDefs";

const settings = (over: Record<string, string> = {}) => ({ "admin.sessionMinutes": "480", "admin.rememberAllowed": "1", "admin.rememberDays": "30", ...over });

describe("session length", () => {
  it("uses the admin session length for a normal sign-in", () => {
    expect(sessionMinutes(settings(), false)).toBe(480);
  });
  it("uses the remember days when asked for and allowed", () => {
    expect(sessionMinutes(settings(), true)).toBe(30 * 24 * 60);
    expect(sessionMinutes(settings({ "admin.rememberDays": "90" }), true)).toBe(90 * 24 * 60);
  });
  it("ignores the request when the admin switched remembering off", () => {
    expect(rememberAllowed(settings({ "admin.rememberAllowed": "0" }))).toBe(false);
    expect(sessionMinutes(settings({ "admin.rememberAllowed": "0" }), true)).toBe(480);
  });
  it("notes kept sign-ins in the audit log only", () => {
    expect(loginDetail(true, 30 * 24 * 60)).toBe("kept signed in, 30 days");
    expect(loginDetail(false, 480)).toBeUndefined();
    expect(loginDetail(true, 24 * 60)).toBe("kept signed in, 1 day");
  });
  it("ends kept sessions when keeping is switched off or the days are lowered", () => {
    const day = 24 * 60 * 60 * 1000;
    const now = 1_000_000_000_000;
    expect(keptSessionAllowed(settings(), now + 30 * day, now)).toBe(true);
    expect(keptSessionAllowed(settings({ "admin.rememberAllowed": "0" }), now + 30 * day, now)).toBe(false);
    expect(keptSessionAllowed(settings({ "admin.rememberDays": "7" }), now + 30 * day, now)).toBe(false);
    expect(keptSessionAllowed(settings({ "admin.rememberDays": "7" }), now + 6 * day, now)).toBe(true);
  });
  it("ships safe defaults: allowed, 30 days, at most 90", () => {
    expect(findDef("admin.rememberAllowed")?.factory).toBe("1");
    const days = findDef("admin.rememberDays");
    expect(days?.factory).toBe("30");
    expect(days?.min).toBe(1);
    expect(days?.max).toBe(90);
  });
});

describe("session version", () => {
  it("accepts a cookie with the current version, and old cookies while the version is 0", () => {
    expect(sessionCurrent(3, 3)).toBe(true);
    expect(sessionCurrent(undefined, 0)).toBe(true);
  });
  it("refuses a cookie after the user's sessions were ended", () => {
    expect(sessionCurrent(2, 3)).toBe(false);
    expect(sessionCurrent(undefined, 1)).toBe(false);
  });
});
