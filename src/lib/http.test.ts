import { describe, expect, it, vi } from "vitest";
import { SourceUnavailable, httpGet } from "@/lib/http";

const res = (body: string, status = 200) => new Response(body, { status });

describe("httpGet", () => {
  it("returns the body on success", async () => {
    const fetchImpl = vi.fn(async () => res("hello"));
    expect(await httpGet("https://x.test", { fetchImpl, waitMs: 0 })).toBe("hello");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("retries three times then throws SourceUnavailable", async () => {
    const fetchImpl = vi.fn(async () => res("oops", 500));
    await expect(httpGet("https://x.test", { fetchImpl, waitMs: 0 })).rejects.toThrow(SourceUnavailable);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("recovers when a later try succeeds", async () => {
    const fetchImpl = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(res("", 503))
      .mockResolvedValueOnce(res("ok"));
    expect(await httpGet("https://x.test", { fetchImpl, waitMs: 0 })).toBe("ok");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("empty body throws SourceUnavailable", async () => {
    const fetchImpl = vi.fn(async () => res("   "));
    await expect(httpGet("https://x.test", { fetchImpl, waitMs: 0 })).rejects.toThrow(SourceUnavailable);
  });

  it("a network error is retried and then reported as SourceUnavailable", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("connection reset");
    });
    await expect(httpGet("https://x.test", { fetchImpl, waitMs: 0 })).rejects.toThrow(SourceUnavailable);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("the error message never contains the request address (it may hold a key)", async () => {
    const fetchImpl = vi.fn(async () => res("x", 500));
    const err = await httpGet("https://x.test/?api_key=SECRET123", { fetchImpl, waitMs: 0 }).catch((e) => e);
    expect(String(err.message)).not.toContain("SECRET123");
  });
});
