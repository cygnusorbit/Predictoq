import { describe, expect, it, vi } from "vitest";
import { formatHealthNote } from "@/lib/health";
import { getTranslator, mergeMessages } from "@/lib/i18n";
import { sendTelegram } from "@/lib/notify";
import type { CollectorResult } from "@/lib/collectors/types";

const ok: CollectorResult = { collector: "eia", status: "ok", rowsAdded: 12, message: "ok" };
const failed: CollectorResult = {
  collector: "usda",
  status: "failed",
  rowsAdded: 0,
  message: "Source unavailable after 3 tries: HTTP 500",
};

describe("formatHealthNote", () => {
  it("lists each collector and its status", () => {
    const note = formatHealthNote([ok, failed], 0, "en");
    expect(note).toContain("eia");
    expect(note).toContain("12");
    expect(note).toContain("usda");
    expect(note).toContain("Some collectors failed.");
  });

  it("includes the failure message", () => {
    expect(formatHealthNote([failed], 0, "en")).toContain("HTTP 500");
  });

  it("says everything finished when all collectors are ok", () => {
    expect(formatHealthNote([ok], 0, "en")).toContain("All collectors finished.");
  });

  it("mentions new data flags only when there are some", () => {
    expect(formatHealthNote([ok], 0, "en")).not.toContain("flags");
    expect(formatHealthNote([ok], 3, "en")).toContain("New data flags: 3");
  });

  it("the Thai note uses Thai strings", () => {
    const note = formatHealthNote([ok], 0, "th");
    expect(note).toContain("สรุปการรันประจำวัน");
    expect(note).not.toContain("Predictoq daily run");
  });
});

describe("translations", () => {
  it("a key missing in Thai falls back to English", () => {
    const en = { a: { x: "English X", y: "English Y" } };
    const th = { a: { x: "Thai X" } };
    const t = getTranslator("th", { en, th });
    expect(t("a.x")).toBe("Thai X");
    expect(t("a.y")).toBe("English Y");
  });

  it("an unknown language falls back to English", () => {
    const t = getTranslator("xx", { en: { a: { x: "English X" } } });
    expect(t("a.x")).toBe("English X");
  });

  it("mergeMessages keeps untouched English branches", () => {
    expect(mergeMessages({ a: { x: "1", y: "2" } }, { a: { x: "9" } })).toEqual({ a: { x: "9", y: "2" } });
  });
});

describe("sendTelegram", () => {
  it("posts the text to the chat", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    await sendTelegram({ token: "T0KEN", chatId: "42", text: "hi", fetchImpl: fetchImpl as unknown as typeof fetch });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/botT0KEN/sendMessage");
    expect(JSON.parse(String(init.body))).toEqual({ chat_id: "42", text: "hi" });
  });

  it("a failed send throws without leaking the token", async () => {
    const fetchImpl = vi.fn(async () => new Response("nope", { status: 401 }));
    const err = await sendTelegram({
      token: "T0KEN",
      chatId: "42",
      text: "hi",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String(err.message)).not.toContain("T0KEN");
  });
});
