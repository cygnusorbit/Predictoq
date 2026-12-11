import { describe, expect, it } from "vitest";
import { auditName, devHandle, devSignInAllowed, memberSessionMinutes, menuVisible, safeNext } from "@/lib/auth/memberRules";
import { findDef, validateSetting } from "@/lib/settingsDefs";

describe("audit name", () => {
  it("uses the email, or member:<id> when there is none", () => {
    expect(auditName({ id: 7, email: "owner@example.com" })).toBe("owner@example.com");
    expect(auditName({ id: 12, email: null })).toBe("member:12");
  });
});

describe("main menu audience", () => {
  it("shows the menu to everyone, or only to signed-in people", () => {
    expect(menuVisible("everyone", false)).toBe(true);
    expect(menuVisible("everyone", true)).toBe(true);
    expect(menuVisible("members", false)).toBe(false);
    expect(menuVisible("members", true)).toBe(true);
  });
  it("defaults to signed-in only and accepts only the listed choices", () => {
    const def = findDef("site.menuAudience");
    expect(def?.factory).toBe("members");
    expect(def && validateSetting(def, "everyone").ok).toBe(true);
    expect(def && validateSetting(def, "members").ok).toBe(true);
    expect(def && validateSetting(def, "nobody").ok).toBe(false);
  });
});

describe("address after sign-in", () => {
  it("keeps a path on this site", () => {
    expect(safeNext("/lottery/picks?game=sg_toto")).toBe("/lottery/picks?game=sg_toto");
    expect(safeNext("/account")).toBe("/account");
  });
  it("refuses other sites, tricks and the sign-in page itself", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/login", "/login?next=/x", "", undefined, null, "/a\nb"]) {
      expect(safeNext(bad)).toBe("/account");
    }
  });
});

describe("customer sign-in length", () => {
  it("lasts 30 days by default, 1 to 365 days allowed", () => {
    const def = findDef("customer.sessionDays");
    expect(def?.factory).toBe("30");
    expect(def?.min).toBe(1);
    expect(def?.max).toBe(365);
    expect(memberSessionMinutes({ "customer.sessionDays": "30" })).toBe(30 * 24 * 60);
  });
});

describe("test sign-in", () => {
  it("never runs in a production build, even on localhost", () => {
    expect(devSignInAllowed("production", "localhost:3000")).toBe(false);
  });
  it("runs only when the page was opened on localhost", () => {
    expect(devSignInAllowed("development", "localhost:3000")).toBe(true);
    expect(devSignInAllowed("development", "127.0.0.1:3000")).toBe(true);
    expect(devSignInAllowed("development", "[::1]:3000")).toBe(true);
    expect(devSignInAllowed("development", "magic-green-wren-58.hostingersite.com")).toBe(false);
    expect(devSignInAllowed("development", "localhost.evil.example")).toBe(false);
    expect(devSignInAllowed("development", null)).toBe(false);
  });
  it("cleans the test name", () => {
    expect(devHandle("  Eddie Lee! ")).toBe("eddielee");
    expect(devHandle("a")).toBeNull();
    expect(devHandle("x".repeat(60))).toHaveLength(40);
  });
});
