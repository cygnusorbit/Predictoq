import { describe, it, expect } from "vitest";
import { DEFAULT_CONFIG } from "@/scanner/config";
import { visible } from "@/scanner/availability";

// EIA spot prices are posted weekly, so a price dated Tuesday may first appear the next Wednesday.
describe("EIA spot release lag", () => {
  const point = [{ date: "2026-12-01", value: 60 }];
  for (const code of ["WTI_SPOT", "HENRY_HUB_SPOT"]) {
    it(`${code} is not visible before the weekly release window has passed`, () => {
      const lag = DEFAULT_CONFIG.releaseLagDays[code] ?? 0; // a missing entry becomes 0 and fails the check below
      expect(lag).toBeGreaterThanOrEqual(7);
      expect(visible(point, lag, "2026-12-07")).toHaveLength(0);
      expect(visible(point, lag, "2026-12-08")).toHaveLength(1);
    });
  }
});
