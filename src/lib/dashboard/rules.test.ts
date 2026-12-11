import { describe, expect, it } from "vitest";
import { changeLayout, cleanLayout, DASH_WIDGETS, daysSince, defaultLayout, parseLayout, validFavorite } from "./rules";

describe("dashboard layout", () => {
  it("starts with every widget on", () => {
    expect(defaultLayout().map((e) => e.id)).toEqual([...DASH_WIDGETS]);
    expect(defaultLayout().every((e) => e.on)).toBe(true);
  });
  it("drops unknown and repeated widgets and adds missing ones at the end", () => {
    expect(cleanLayout([{ id: "health", on: false }, { id: "nope", on: true }, { id: "health", on: true }, "x"])).toEqual([
      { id: "health", on: false },
      { id: "favorites", on: true },
      { id: "myNumbers", on: true },
      { id: "markets", on: true },
    ]);
    expect(parseLayout("{bad")).toEqual(defaultLayout());
    expect(parseLayout(null)).toEqual(defaultLayout());
  });
  it("hides, shows and moves one widget", () => {
    const hidden = changeLayout(defaultLayout(), "markets", "hide");
    expect(hidden.find((e) => e.id === "markets")?.on).toBe(false);
    expect(changeLayout(hidden, "markets", "show").find((e) => e.id === "markets")?.on).toBe(true);
    expect(changeLayout(defaultLayout(), "myNumbers", "up").map((e) => e.id)).toEqual(["myNumbers", "favorites", "markets", "health"]);
    expect(changeLayout(defaultLayout(), "favorites", "up")).toEqual(defaultLayout());
    expect(changeLayout(defaultLayout(), "health", "down")).toEqual(defaultLayout());
    expect(changeLayout(defaultLayout(), "nope", "up")).toEqual(defaultLayout());
  });
});

describe("stars", () => {
  it("accepts series codes and known lottery games only", () => {
    expect(validFavorite("series", "WTI_SPOT")).toBe(true);
    expect(validFavorite("lottery", "sg_toto")).toBe(true);
    expect(validFavorite("lottery", "us_powerball")).toBe(false);
    expect(validFavorite("series", "wti spot")).toBe(false);
    expect(validFavorite("series", "A".repeat(41))).toBe(false);
    expect(validFavorite("user", "1")).toBe(false);
  });
});

describe("data age", () => {
  it("counts whole days", () => {
    expect(daysSince("2026-12-01", "2026-12-11")).toBe(10);
    expect(daysSince("2026-12-11", "2026-12-11")).toBe(0);
    expect(daysSince(null, "2026-12-11")).toBeNull();
    expect(daysSince("soon", "2026-12-11")).toBeNull();
  });
});
