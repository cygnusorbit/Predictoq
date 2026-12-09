import { afterEach, describe, expect, it, vi } from "vitest";
import { twoStepApplies } from "@/lib/auth/twoStepMode";

afterEach(() => vi.unstubAllEnvs());

describe("twoStepApplies", () => {
  it("applies on the live site only", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(twoStepApplies()).toBe(true);
    vi.stubEnv("NODE_ENV", "development");
    expect(twoStepApplies()).toBe(false);
    vi.stubEnv("NODE_ENV", "test");
    expect(twoStepApplies()).toBe(false);
  });
});
