import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { DrawInput } from "@/lib/lottery/normalize";
import {
  fetchSgDraw, formatSingaporeNote, parse4dPage, parseTotoPage, runSingaporeUpdate, type SgGame,
} from "@/lib/lottery/singaporeUpdate";

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const TOTO_HTML = fixture("sg-toto-4241.html");
const FOURD_HTML = fixture("sg-4d-5571.html");
const NOW = new Date("2026-12-10T12:00:00Z");

const page = (html: string): Response => new Response(html, { status: 200 });
const draw = (n: number) => (url: string) => decodeURIComponent(url).includes(Buffer.from(`DrawNumber=${n}`).toString("base64"));

/** A fetch that serves the fixtures only for the given draw numbers; every other number answers with an empty page. */
function fakeFetch(served: Record<SgGame, number[]>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const isToto = url.includes("toto_results");
    const nums = isToto ? served.sg_toto : served.sg_4d;
    return page(nums.some((n) => draw(n)(url)) ? (isToto ? TOTO_HTML : FOURD_HTML) : "<html></html>");
  });
}

describe("Singapore pages", () => {
  it("reads a TOTO result page", () => {
    const [d] = parseTotoPage(TOTO_HTML);
    expect(d?.drawNumber).toBe(4241);
    expect(d?.numbers).toEqual([12, 14, 20, 21, 47, 48]);
    expect(d?.additional).toBe(40);
    expect(d?.groups).toHaveLength(7);
  });
  it("reads a 4D result page", () => {
    const [d] = parse4dPage(FOURD_HTML);
    expect(d?.drawNumber).toBe(5571);
    expect(d?.first).toBe("0437");
    expect(d?.second).toBe("2021");
    expect(d?.consolation).toHaveLength(10);
  });
  it("returns nothing for a page without a draw", () => {
    expect(parseTotoPage("<html></html>")).toEqual([]);
    expect(parse4dPage("<html></html>")).toEqual([]);
  });
  it("fetchSgDraw returns null when the number is not published", async () => {
    expect(await fetchSgDraw("sg_toto", 4242, fakeFetch({ sg_toto: [], sg_4d: [] }))).toBeNull();
  });
});

describe("runSingaporeUpdate", () => {
  const latest = (game: SgGame) => Promise.resolve(game === "sg_toto" ? { number: 4240, date: "2026-12-03" } : { number: 5570, date: "2026-12-05" });

  it("stores new draws and stops at the first number not published yet", async () => {
    const stored: DrawInput[] = [];
    const add = vi.fn(async (inputs: DrawInput[]) => { stored.push(...inputs); return { added: inputs.length, skipped: 0, conflicts: [] }; });
    const note = await runSingaporeUpdate(NOW, { fetchImpl: fakeFetch({ sg_toto: [4241], sg_4d: [5571] }), add, latestStored: latest, delayMs: 0 });
    expect(stored.map((d) => `${d.gameCode}:${d.drawKey}`).sort()).toEqual(["sg_4d:5571", "sg_toto:4241"]);
    expect(note).toContain("Singapore TOTO: latest 2026-12-07 (ok)");
    expect(note).toContain("Singapore 4D: latest 2026-12-06 (ok)");
  });

  it("makes no request while a newer TOTO draw cannot exist yet", async () => {
    const f = fakeFetch({ sg_toto: [], sg_4d: [] });
    const recent = (game: SgGame) => Promise.resolve(game === "sg_toto" ? { number: 4241, date: "2026-12-09" } : { number: 5571, date: "2026-12-10" });
    const note = await runSingaporeUpdate(NOW, { fetchImpl: f, latestStored: recent, delayMs: 0 });
    expect(f).not.toHaveBeenCalled();
    expect(note).toContain("(ok)");
  });

  it("flags a game that is overdue", () => {
    expect(formatSingaporeNote("sg_toto", "2026-11-20", NOW, 0, 0, 0)).toContain("OVERDUE");
    expect(formatSingaporeNote("sg_4d", "2026-12-08", NOW, 0, 0, 0)).toContain("(ok)");
  });

  it("reports a draw that fails the checks and does not store it", async () => {
    const bad = TOTO_HTML.replace(/class=(["'])win1\1>\s*12/, "class=$1win1$1>14");
    const f = vi.fn(async (input: RequestInfo | URL) => page(String(input).includes("toto_results") && draw(4241)(String(input)) ? bad : "<html></html>"));
    const add = vi.fn();
    const note = await runSingaporeUpdate(NOW, { fetchImpl: f, add, latestStored: latest, delayMs: 0 });
    expect(add).not.toHaveBeenCalled();
    expect(note).toContain("1 draw(s) rejected");
  });

  it("never throws", async () => {
    const boom = vi.fn(async () => { throw new Error("offline"); });
    const note = await runSingaporeUpdate(NOW, { fetchImpl: boom as unknown as typeof fetch, latestStored: latest, delayMs: 0 });
    expect(note).toContain("update failed (offline)");
  });

  it("says so when nothing is stored", async () => {
    const note = await runSingaporeUpdate(NOW, { latestStored: () => Promise.resolve(null), delayMs: 0 });
    expect(note).toContain("no draws stored");
  });
});
