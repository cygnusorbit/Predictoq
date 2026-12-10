import type { SourceInput } from "@/lib/store";
import { usEnergyHolidaysRange } from "@/lib/holidays";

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
  CRUDE_STOCKS_US: { route: "petroleum/stoc/wstk", series: "WCESTUS1", frequency: "weekly" },
  NATGAS_STORAGE_L48: { route: "natural-gas/stor/wkly", series: "NW2_EPG0_SWO_R48_BCF", frequency: "weekly" },
};

/** EIA series that publish every business day. Weekly series are left out of the daily gap checks. */
export const EIA_DAILY_SERIES = Object.keys(EIA_SERIES).filter((code) => EIA_SERIES[code]!.frequency === "daily");

/** Human-readable names and units for the Data Library. */
export const SERIES_LABELS: Record<string, { name: string; unit: string; marketTimezone: string; sourceCode: string }> = {
  WTI_SPOT: { name: "WTI crude oil spot price (Cushing, OK)", unit: "USD per barrel", marketTimezone: "America/New_York", sourceCode: "eia" },
  HENRY_HUB_SPOT: { name: "Henry Hub natural gas spot price", unit: "USD per MMBtu", marketTimezone: "America/New_York", sourceCode: "eia" },
  ILLINOIS_CORN_CASH_CHICAGO: { name: "Illinois corn cash price, Chicago mills and processors, yellow US #2, current delivery", unit: "USD per bushel", marketTimezone: "America/Chicago", sourceCode: "usda_ams" },
  CRUDE_STOCKS_US: { name: "US commercial crude oil stocks excluding SPR (weekly)", unit: "thousand barrels", marketTimezone: "America/New_York", sourceCode: "eia" },
  NATGAS_STORAGE_L48: { name: "Lower 48 working natural gas in underground storage (weekly)", unit: "Bcf", marketTimezone: "America/New_York", sourceCode: "eia" },
  CORN_CONDITION_EXCELLENT: { name: "Corn crop condition, percent rated Excellent (US, weekly)", unit: "percent", marketTimezone: "America/Chicago", sourceCode: "usda_nass" },
  CORN_CONDITION_GOOD: { name: "Corn crop condition, percent rated Good (US, weekly)", unit: "percent", marketTimezone: "America/Chicago", sourceCode: "usda_nass" },
  CFTC_WTI_NONCOMM_NET: { name: "WTI crude oil (NYMEX): non-commercial net position (long minus short)", unit: "contracts", marketTimezone: "America/New_York", sourceCode: "cftc" },
  CFTC_WTI_OPEN_INTEREST: { name: "WTI crude oil (NYMEX): open interest", unit: "contracts", marketTimezone: "America/New_York", sourceCode: "cftc" },
  CFTC_NATGAS_NONCOMM_NET: { name: "Natural gas (NYMEX): non-commercial net position (long minus short)", unit: "contracts", marketTimezone: "America/New_York", sourceCode: "cftc" },
  CFTC_NATGAS_OPEN_INTEREST: { name: "Natural gas (NYMEX): open interest", unit: "contracts", marketTimezone: "America/New_York", sourceCode: "cftc" },
  CFTC_CORN_NONCOMM_NET: { name: "Corn (CBOT): non-commercial net position (long minus short)", unit: "contracts", marketTimezone: "America/Chicago", sourceCode: "cftc" },
  CFTC_CORN_OPEN_INTEREST: { name: "Corn (CBOT): open interest", unit: "contracts", marketTimezone: "America/Chicago", sourceCode: "cftc" },
};

export type CftcSeriesConfig = {
  /** CFTC contract market code, as text (keeps leading zeros). */
  marketCode: string;
  metric: "noncomm_net" | "open_interest";
};

/** CFTC Commitments of Traders (legacy, futures only). Weekly: positions as of Tuesday, released Friday. */
export const CFTC_SERIES: Record<string, CftcSeriesConfig> = {
  CFTC_WTI_NONCOMM_NET: { marketCode: "067651", metric: "noncomm_net" },
  CFTC_WTI_OPEN_INTEREST: { marketCode: "067651", metric: "open_interest" },
  CFTC_NATGAS_NONCOMM_NET: { marketCode: "023651", metric: "noncomm_net" },
  CFTC_NATGAS_OPEN_INTEREST: { marketCode: "023651", metric: "open_interest" },
  CFTC_CORN_NONCOMM_NET: { marketCode: "002602", metric: "noncomm_net" },
  CFTC_CORN_OPEN_INTEREST: { marketCode: "002602", metric: "open_interest" },
};

export const CFTC_SOURCE: SourceInput = {
  code: "cftc",
  name: "U.S. Commodity Futures Trading Commission (CFTC), Commitments of Traders",
  pageUrl: "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",
  license: "CFTC public data. Cite the CFTC as the source.",
  schedule: "Weekly (positions as of Tuesday, released Friday)",
  timezone: "America/New_York",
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
const US_ENERGY_HOLIDAYS = usEnergyHolidaysRange(2022, 2035); // rule-based (see holidays.ts); 2026 matches the list confirmed against EIA data

/**
 * Weekdays where EIA publishes no spot price although the exchange was open (Columbus Day, Veterans Day, one-off
 * vendor gaps). Kept apart from the exchange rules above. Every day here was asked of the EIA API one day at a
 * time on 2026-12-10 and returned no row, so these are source gaps, not collection failures. Add a day only after
 * that check. Days EIA has not published yet are not listed; they stay a warn-only gap flag until they appear.
 */
export const EIA_NO_PRICE_DAYS: Record<string, string[]> = {
  WTI_SPOT: [
    "2022-10-25", "2022-12-13", "2023-03-07", "2023-10-09", "2023-11-10",
    "2024-02-06", "2024-04-16", "2025-01-09", "2025-10-13", "2025-11-11",
  ],
  HENRY_HUB_SPOT: [
    "2022-10-10", "2023-10-09", "2024-10-14", "2025-10-13", "2025-11-11",
    "2025-11-28", "2025-12-26", "2026-01-02",
  ],
};

export const SERIES_HOLIDAYS: Record<string, string[]> = {
  WTI_SPOT: [...US_ENERGY_HOLIDAYS, ...(EIA_NO_PRICE_DAYS.WTI_SPOT ?? [])],
  HENRY_HUB_SPOT: [...US_ENERGY_HOLIDAYS, ...(EIA_NO_PRICE_DAYS.HENRY_HUB_SPOT ?? [])],
};


export type MarsSeriesConfig = {
  /** USDA AMS Market News report (slug) id. */
  reportId: number;
  commodity: string;
  /** Exact field values a row must have to belong to this series. */
  filters: Record<string, string>;
  /** Row field that holds the price. */
  valueField: string;
};

/**
 * USDA AMS Market News (MARS API) daily reports. This is a cash bid price, not a futures price,
 * and it is one named location, chosen so the series keeps the same meaning over time.
 * Not in the daily gap checks: USDA's reporting holidays are not the same as the energy list.
 */
export const MARS_SERIES: Record<string, MarsSeriesConfig> = {
  ILLINOIS_CORN_CASH_CHICAGO: {
    reportId: 3192,
    commodity: "Corn",
    filters: { trade_loc: "Chicago", delivery_point: "Mills and Processors", current: "Yes", class: "Yellow", grade: "US #2" },
    valueField: "avg_price",
  },
};

export const MARS_SOURCE: SourceInput = {
  code: "usda_ams",
  name: "USDA Agricultural Marketing Service (AMS), Market News",
  pageUrl: "https://mymarketnews.ams.usda.gov/",
  license: "USDA Market News data is free to the public. Cite USDA AMS Market News as the source.",
  schedule: "Daily, business days (Illinois Grain Bids, report 3192)",
  timezone: "America/Chicago",
};


/**
 * RESEARCH ONLY. EIA futures prices (NYMEX contracts 1 and 2, daily). EIA stopped publishing them after 2024-04-05,
 * and the underlying NYMEX data is licensed to EIA by a third party, so these are used for private scanner tests,
 * never shown in the Data Library or to users, and never part of the daily run.
 * Kept out of EIA_SERIES and SERIES_LABELS on purpose.
 */
export const EIA_FUTURES_SERIES: Record<string, EiaSeriesConfig> = {
  FUT_WTI_C1: { route: "petroleum/pri/fut", series: "RCLC1", frequency: "daily" },
  FUT_WTI_C2: { route: "petroleum/pri/fut", series: "RCLC2", frequency: "daily" },
  FUT_HH_C1: { route: "natural-gas/pri/fut", series: "RNGC1", frequency: "daily" },
  FUT_HH_C2: { route: "natural-gas/pri/fut", series: "RNGC2", frequency: "daily" },
};

export const EIA_FUTURES_SOURCE: SourceInput = {
  code: "eia_futures",
  name: "EIA, NYMEX futures prices (research only, ends 2024-04-05)",
  pageUrl: "https://www.eia.gov/dnav/pet/pet_pri_fut_s1_d.htm",
  license: "Research use only. EIA data is public domain, but the NYMEX prices come from a third party. Not shown to users.",
  schedule: "None. EIA no longer publishes new values.",
  timezone: "America/New_York",
};

export const EIA_FUTURES_LABELS: Record<string, { name: string; unit: string; marketTimezone: string }> = {
  FUT_WTI_C1: { name: "NYMEX WTI crude, contract 1 (research only)", unit: "USD per barrel", marketTimezone: "America/New_York" },
  FUT_WTI_C2: { name: "NYMEX WTI crude, contract 2 (research only)", unit: "USD per barrel", marketTimezone: "America/New_York" },
  FUT_HH_C1: { name: "NYMEX natural gas, contract 1 (research only)", unit: "USD per MMBtu", marketTimezone: "America/New_York" },
  FUT_HH_C2: { name: "NYMEX natural gas, contract 2 (research only)", unit: "USD per MMBtu", marketTimezone: "America/New_York" },
};

/**
 * The official page for each series itself (not just the source home page), shown in the Data Library.
 * Each address was opened and checked on 2026-12-10. Government pages only; never an API address or a key.
 * Research-only series (EIA futures) are not listed on purpose.
 */
export const SERIES_PAGES: Record<string, string> = {
  WTI_SPOT: "https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm",
  HENRY_HUB_SPOT: "https://www.eia.gov/dnav/ng/ng_pri_fut_s1_d.htm",
  CRUDE_STOCKS_US: "https://www.eia.gov/dnav/pet/pet_stoc_wstk_dcu_nus_w.htm",
  NATGAS_STORAGE_L48: "https://www.eia.gov/dnav/ng/ng_stor_wkly_s1_w.htm",
  ILLINOIS_CORN_CASH_CHICAGO: "https://mymarketnews.ams.usda.gov/viewReport/3192",
  CORN_CONDITION_EXCELLENT: "https://esmis.nal.usda.gov/publication/crop-progress",
  CORN_CONDITION_GOOD: "https://esmis.nal.usda.gov/publication/crop-progress",
  CFTC_WTI_NONCOMM_NET: "https://www.cftc.gov/dea/futures/deanymesf.htm",
  CFTC_WTI_OPEN_INTEREST: "https://www.cftc.gov/dea/futures/deanymesf.htm",
  CFTC_NATGAS_NONCOMM_NET: "https://www.cftc.gov/dea/futures/deanymesf.htm",
  CFTC_NATGAS_OPEN_INTEREST: "https://www.cftc.gov/dea/futures/deanymesf.htm",
  CFTC_CORN_NONCOMM_NET: "https://www.cftc.gov/dea/futures/deacbtsf.htm",
  CFTC_CORN_OPEN_INTEREST: "https://www.cftc.gov/dea/futures/deacbtsf.htm",
};
