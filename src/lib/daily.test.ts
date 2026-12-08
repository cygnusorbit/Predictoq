import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/lib/db/client";
import { observations } from "@/lib/db/schema";
import { prepareTestDb, resetTestDb } from "@/test/db";
import { registerSource } from "@/lib/store";
import { SourceUnavailable } from "@/lib/http";
import { dailyOptionsFromEnv, runDaily } from "@/lib/daily";
import type { Collector } from "@/lib/collectors/types";

beforeAll(prepareTestDb);
afterAll(closeDb);
beforeEach(async () => {
  await resetTestDb();
  await registerSource({
    code: "eia",
    name: "EIA",
    pageUrl: "https://www.eia.gov/opendata/",
    license: "",
    schedule: "",
    timezone: "America/New_York",
  });
});

const NOW = new Date("2026-12-08T10:00:00Z");
const good: Collector = {
  code: "eia",
  collect: async () => [
    { seriesCode: "WTI_SPOT", obsDate: "2026-12-07", value: 60, sourceCode: "eia", collectedAt: NOW.toISOString() },
  ],
};
const broken: Collector = {
  code: "eia",
  collect: async () => {
    throw new SourceUnavailable("Source unavailable after 3 tries: HTTP 500");
  },
};

describe("runDaily", () => {
  it("collects, builds the note and reports ok", async () => {
    const out = await runDaily({ collectors: [good], seriesCodes: ["WTI_SPOT"], now: NOW });
    expect(out.ok).toBe(true);
    expect(out.note).toContain("eia");
    expect(await getDb().select().from(observations)).toHaveLength(1);
    expect(out.telegramSent).toBe(false);
  });

  it("reports a failed collector and writes nothing", async () => {
    const out = await runDaily({ collectors: [broken], seriesCodes: [], now: NOW });
    expect(out.ok).toBe(false);
    expect(out.note).toContain("HTTP 500");
    expect(await getDb().select().from(observations)).toHaveLength(0);
  });

  it("sends the note to Telegram when configured", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}"));
    const out = await runDaily({
      collectors: [good],
      seriesCodes: [],
      now: NOW,
      telegram: { token: "T", chatId: "42", fetchImpl: fetchImpl as unknown as typeof fetch },
    });
    expect(out.telegramSent).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a Telegram failure does not hide the data result", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 401 }));
    const out = await runDaily({
      collectors: [good],
      seriesCodes: [],
      now: NOW,
      telegram: { token: "T", chatId: "42", fetchImpl: fetchImpl as unknown as typeof fetch },
    });
    expect(out.ok).toBe(true);
    expect(out.telegramSent).toBe(false);
  });
});

describe("dailyOptionsFromEnv", () => {
  it("skips keyed collectors without keys and Telegram without a token; CFTC needs no key", () => {
    const o = dailyOptionsFromEnv({} as NodeJS.ProcessEnv);
    expect(o.collectors.map((c) => c.code)).toEqual(["cftc"]);
    expect(o.telegram).toBeUndefined();
  });
  it("adds EIA, NASS and Telegram when configured", () => {
    const o = dailyOptionsFromEnv({
      EIA_API_KEY: "k",
      NASS_API_KEY: "n",
      MARS_API_KEY: "m",
      TELEGRAM_BOT_TOKEN: "t",
      TELEGRAM_CHAT_ID: "1",
    } as unknown as NodeJS.ProcessEnv);
    expect(o.collectors.map((c) => c.code)).toEqual(["eia", "usda_nass", "usda_ams", "cftc"]);
    expect(o.telegram?.chatId).toBe("1");
    expect(o.seriesCodes).toEqual(["WTI_SPOT", "HENRY_HUB_SPOT"]); // weekly series are not gap-checked daily
  });
});
