import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import th from "../../../messages/th.json";
import { goldenNumber, mgoldNumber } from "@/lib/lottery/view";

/** First, second and third prize with the mgold and golden numbers shown on magnum4d.my on 2026-12-10 (draws 456/26 to 460/26). */
const LIVE: Array<[string, string, string, string, string, string]> = [
  ["456/26", "5856", "4672", "6463", "567263", "18"],
  ["457/26", "2246", "3573", "2229", "467329", "02"],
  ["458/26", "9489", "7538", "6418", "893818", "14"],
  ["459/26", "3663", "6414", "7355", "631455", "06"],
  ["460/26", "3400", "6190", "4815", "009015", "04"],
];

describe("mgold and 4D Jackpot Gold numbers", () => {
  it.each(LIVE)("matches the live page for draw %s", (_draw, first, second, third, mgold, golden) => {
    expect(mgoldNumber(first, second, third)).toBe(mgold);
    expect(goldenNumber(first)).toBe(golden);
  });
  it("keeps the golden number between 00 and 19", () => {
    expect(goldenNumber("0000")).toBe("00");
    expect(goldenNumber("4999")).toBe("09");
    expect(goldenNumber("5000")).toBe("10");
    expect(goldenNumber("9999")).toBe("19");
  });
  it("gives nothing for a missing or malformed prize", () => {
    expect(mgoldNumber("", "6190", "4815")).toBeNull();
    expect(mgoldNumber("3400", "619", "4815")).toBeNull();
    expect(goldenNumber("")).toBeNull();
    expect(goldenNumber("34a0")).toBeNull();
  });
  it.each([["English", en], ["Thai", th]])("has %s labels for the cards", (_n, messages) => {
    const l = (messages as { app: { lottery: Record<string, unknown> } }).app.lottery;
    for (const k of ["mgoldNumber", "goldenNumber", "goldBoxTitle", "derivedNote"]) expect(l[k], k).toBeTruthy();
  });
});
