import { describe, expect, it } from "vitest";
import { SERIES_LABELS, SERIES_PAGES } from "@/lib/seriesConfig";

describe("SERIES_PAGES", () => {
  it("every Data Library series has an official page", () => {
    for (const code of Object.keys(SERIES_LABELS)) {
      expect(SERIES_PAGES[code] !== undefined).toBe(true);
    }
  });

  it("has no page for a series that is not in the Data Library", () => {
    for (const code of Object.keys(SERIES_PAGES)) {
      expect(SERIES_LABELS[code] !== undefined).toBe(true);
    }
  });

  it("every link is https on an official government host", () => {
    for (const url of Object.values(SERIES_PAGES)) {
      expect(url).toMatch(/^https:\/\/([a-z0-9-]+\.)*(eia|cftc|usda)\.gov\//);
    }
  });
});
