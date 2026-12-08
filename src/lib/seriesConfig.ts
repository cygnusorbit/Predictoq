import type { SourceInput } from "@/lib/store";

export type EiaSeriesConfig = {
  /** EIA APIv2 route, without /data. */
  route: string;
  /** Value of the `series` facet. */
  series: string;
  frequency: "daily" | "weekly" | "monthly";
};

/**
 * Routes are from the EIA APIv2 tree. VERIFY each one with a real key before
 * the first live run: GET https://api.eia.gov/v2/<route>/?api_key=KEY lists its facets.
 */
export const EIA_SERIES: Record<string, EiaSeriesConfig> = {
  WTI_SPOT: { route: "petroleum/pri/spt", series: "RWTC", frequency: "daily" },
  HENRY_HUB_SPOT: { route: "natural-gas/pri/fut", series: "RNGWHHD", frequency: "daily" },
};

/** Human-readable names and units for the Data Library. */
export const SERIES_LABELS: Record<string, { name: string; unit: string; marketTimezone: string }> = {
  WTI_SPOT: { name: "WTI crude oil spot price (Cushing, OK)", unit: "USD per barrel", marketTimezone: "America/New_York" },
  HENRY_HUB_SPOT: { name: "Henry Hub natural gas spot price", unit: "USD per MMBtu", marketTimezone: "America/New_York" },
};

/** Public page only. Never an API address or a key. */
export const EIA_SOURCE: SourceInput = {
  code: "eia",
  name: "U.S. Energy Information Administration (EIA)",
  pageUrl: "https://www.eia.gov/opendata/",
  license: "EIA data, attribution to EIA requested. See https://www.eia.gov/about/copyrights_reuse.php",
  schedule: "Spot prices daily on business days",
  timezone: "America/New_York",
};

/**
 * Days with no data that are NOT gaps (market holidays), per series, as YYYY-MM-DD.
 * Left empty on purpose: fill from the source's own holiday calendar, never guess.
 * Until filled, a holiday shows up as a "gap" flag, which is safe (it only warns).
 */
export const SERIES_HOLIDAYS: Record<string, string[]> = {};
