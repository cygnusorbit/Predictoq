import { describe, expect, it } from "vitest";
import { buildHealth, isAuthorized } from "@/lib/healthCheck";

describe("isAuthorized", () => {
  it("is false when no token is configured", () => {
    expect(isAuthorized("anything", undefined)).toBe(false);
    expect(isAuthorized("", "")).toBe(false);
  });
  it("is false when the header is missing or wrong", () => {
    expect(isAuthorized(null, "secret")).toBe(false);
    expect(isAuthorized("nope", "secret")).toBe(false);
    expect(isAuthorized("secre", "secret")).toBe(false);
  });
  it("is true only for the exact token", () => {
    expect(isAuthorized("secret", "secret")).toBe(true);
  });
});

describe("buildHealth", () => {
  const ok = async () => {};
  const down = async () => {
    throw new Error("connect ECONNREFUSED srv2050.hstgr.io");
  };

  it("public answer has only status and version and never touches the database", async () => {
    let called = false;
    const out = await buildHealth({
      detailed: false,
      version: "0.0.1",
      checkDb: async () => {
        called = true;
      },
    });
    expect(out).toEqual({ status: "ok", version: "0.0.1" });
    expect(called).toBe(false);
  });

  it("detailed answer reports the database as ok", async () => {
    expect(await buildHealth({ detailed: true, version: "0.0.1", checkDb: ok })).toEqual({
      status: "ok",
      version: "0.0.1",
      db: "ok",
    });
  });

  it("detailed answer reports a down database without any error text", async () => {
    const out = await buildHealth({ detailed: true, version: "0.0.1", checkDb: down });
    expect(out).toEqual({ status: "degraded", version: "0.0.1", db: "down" });
    expect(JSON.stringify(out)).not.toContain("hstgr");
  });
});
