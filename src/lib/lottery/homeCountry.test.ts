import { describe, expect, it } from "vitest";
import { pickHomeCountry } from "@/lib/lottery/homeCountry";

describe("pickHomeCountry", () => {
  it("uses the requested country when it is available", () => {
    expect(pickHomeCountry(["sg"], ["sg", "th", "my"])).toBe("sg");
  });
  it("falls back to Thailand for a missing or unknown request", () => {
    expect(pickHomeCountry([undefined], ["sg", "th", "my"])).toBe("th");
    expect(pickHomeCountry(["xx"], ["sg", "th", "my"])).toBe("th");
  });
  it("ignores a requested country that is switched off", () => {
    expect(pickHomeCountry(["my"], ["sg", "th"])).toBe("th");
  });
  it("takes the first available country when Thailand is off too", () => {
    expect(pickHomeCountry([undefined], ["sg", "my"])).toBe("sg");
  });
  it("returns nothing when no country is available", () => {
    expect(pickHomeCountry(["th"], [])).toBeUndefined();
  });
  it("prefers the address over the remembered country", () => {
    expect(pickHomeCountry(["sg", "my"], ["sg", "th", "my"])).toBe("sg");
  });
  it("uses the remembered country when the address names none or an unknown one", () => {
    expect(pickHomeCountry([undefined, "my"], ["sg", "th", "my"])).toBe("my");
    expect(pickHomeCountry(["xx", "my"], ["sg", "th", "my"])).toBe("my");
  });
  it("uses the admin default when nothing is chosen, and ignores an unknown default", () => {
    expect(pickHomeCountry([undefined, undefined], ["sg", "th", "my"], "sg")).toBe("sg");
    expect(pickHomeCountry([], ["sg", "my"], "xx")).toBe("sg");
  });
});
