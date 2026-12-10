import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import th from "../../../messages/th.json";
import { ALL_GAMES, COUNTRIES, COUNTRY_OF, GAME_SLUG, PICK_GAMES, SOURCES, findCountry, fourDGroup, gameFromParam, hasPicks, isFourD } from "@/lib/lottery/countries";
import { PAGE_TIERS, SUMMARY_TIERS } from "@/lib/lottery/view";

const text = (messages: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((node, key) => (node !== null && typeof node === "object" ? (node as Record<string, unknown>)[key] : undefined), messages);

describe("lottery countries and games", () => {
  it("lists every game under exactly one country, matching COUNTRY_OF", () => {
    for (const g of ALL_GAMES) {
      const owners = COUNTRIES.filter((c) => c.games.includes(g));
      expect(owners.map((c) => c.slug)).toEqual([COUNTRY_OF[g]]);
    }
  });
  it("gives every game its own address name, so a lookup by name alone is never ambiguous", () => {
    const slugs = ALL_GAMES.map((g) => GAME_SLUG[g]);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
  it("finds Malaysia and its Magnum 4D game by address name or code", () => {
    expect(findCountry("my")?.games).toContain("my_magnum_4d");
    expect(gameFromParam("magnum-4d")).toBe("my_magnum_4d");
    expect(gameFromParam("my_magnum_4d")).toBe("my_magnum_4d");
    expect(gameFromParam("4d")).toBe("sg_4d");
  });
  it("treats Singapore 4D and Magnum 4D as four-digit games with their own second group name", () => {
    expect(isFourD("sg_4d")).toBe(true);
    expect(isFourD("my_magnum_4d")).toBe(true);
    expect(isFourD("sg_toto")).toBe(false);
    expect(fourDGroup("sg_4d")).toBe("starter");
    expect(fourDGroup("my_magnum_4d")).toBe("special");
    expect(PAGE_TIERS.sg_4d).toContain("starter");
    expect(PAGE_TIERS.my_magnum_4d).toContain("special");
    expect(PAGE_TIERS.my_magnum_4d).not.toContain("starter");
  });
  it("makes picks for Singapore and Thailand only", () => {
    expect(hasPicks("my_magnum_4d")).toBe(false);
    expect(hasPicks("sg_toto")).toBe(true);
    expect(PICK_GAMES.every((g) => COUNTRY_OF[g] !== "my")).toBe(true);
    expect(PICK_GAMES).toContain("th_glo");
  });
  it("has a source for every game", () => {
    for (const g of ALL_GAMES) expect(SOURCES[g].url).toMatch(/^https:\/\//);
  });
  it.each([["English", en], ["Thai", th]])("has %s names, country and prize labels for every listed game", (_name, messages) => {
    for (const g of ALL_GAMES) {
      expect(text(messages, `app.lottery.games.${g}`), `games.${g}`).toBeTypeOf("string");
      expect(text(messages, `app.lottery.shortGames.${g}`), `shortGames.${g}`).toBeTypeOf("string");
      expect(text(messages, `app.lottery.countries.${COUNTRY_OF[g]}`), `countries.${COUNTRY_OF[g]}`).toBeTypeOf("string");
      for (const tier of [...PAGE_TIERS[g], ...SUMMARY_TIERS[g]]) expect(text(messages, `app.lottery.tier.${tier}`), `tier.${tier} (${g})`).toBeTypeOf("string");
    }
  });
});
