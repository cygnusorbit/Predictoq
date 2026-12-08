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
export const SERIES_LABELS: Record<string, { name: string; unit: string; marketTimezone: string; sourceCode: string }> = {
  WTI_SPOT: { name: "WTI crude oil spot price (Cushing, OK)", unit: "USD per barrel", marketTimezone: "America/New_York", sourceCode: "eia" },
  HENRY_HUB_SPOT: { name: "Henry Hub natural gas spot price", unit: "USD per MMBtu", marketTimezone: "America/New_York", sourceCode: "eia" },
  CORN_CONDITION_EXCELLENT: { name: "Corn crop condition, percent rated Excellent (US, weekly)", unit: "percent", marketTimezone: "America/Chicago", sourceCode: "usda_nass" },
  CORN_CONDITION_GOOD: { name: "Corn crop condition, percent rated Good (US, weekly)", unit: "percent", marketTimezone: "America/Chicago", sourceCode: "usda_nass" },
};

export type NassSeriesConfig = {
  commodity: string;
  /** Exact NASS Quick Stats short_desc. */
  shortDesc: string;
};

/** USDA NASS Quick Stats, national weekly survey series. Weekly and seasonal, so no daily gap checks. */
export const NASS_SERIES: Record<string, NassSeriesConfig> = {
  CORN_CONDITION_EXCELLENT: { commodity: "CORN", shortDesc: "CORN - CONDITION, MEASURED IN PCT EXCELLENT" },
  CORN_CONDITION_GOOD: { commodity: "CORN", shortDesc: "CORN - CONDITION, MEASURED IN PCT GOOD" },
};

export const NASS_SOURCE: SourceInput = {
  code: "usda_nass",
  name: "USDA National Agricultural Statistics Service (NASS), Crop Progress",
  pageUrl: "https://quickstats.nass.usda.gov/",
  license: "USDA NASS public data. Cite USDA NASS as the source.",
  schedule: "Weekly (Mondays during the growing season)",
  timezone: "America/Chicago",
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
 * Fill from observed source data; 2026 US list below.
 * Until filled, a holiday shows up as a "gap" flag, which is safe (it only warns).
 */
const US_ENERGY_HOLIDAYS_2026 = [
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
  "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
]; // US market holidays; confirmed live: no EIA spot price on 2026-11-26. Re-check the others against EIA data when they pass.

export const SERIES_HOLIDAYS: Record<string, string[]> = {
  WTI_SPOT: US_ENERGY_HOLIDAYS_2026,
  HENRY_HUB_SPOT: US_ENERGY_HOLIDAYS_2026,
};
