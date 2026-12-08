import { visible } from "@/scanner/availability";
import { pctChange, seasonalDeviation, positioningPercentile } from "@/scanner/features";
import type { Point, ScannerConfig } from "@/scanner/types";

export type Market = {
  code: string;
  /** Series traded (daily price). */
  price: string;
  /** Weekly or seasonal fundamental (inventory, storage or crop condition). */
  fundamental: string;
  /** Weekly CFTC non-commercial net position. */
  positioning: string;
};

export type FeatureVector = {
  date: string;
  /** Momentum short, momentum long, seasonal deviation, positioning percentile. */
  values: [number, number, number, number];
};

export const MARKETS: Market[] = [
  { code: "WTI", price: "WTI_SPOT", fundamental: "CRUDE_STOCKS_US", positioning: "CFTC_WTI_NONCOMM_NET" },
  { code: "HENRY_HUB", price: "HENRY_HUB_SPOT", fundamental: "NATGAS_STORAGE_L48", positioning: "CFTC_NATGAS_NONCOMM_NET" },
  { code: "CORN", price: "ILLINOIS_CORN_CASH_CHICAGO", fundamental: "CORN_CONDITION_EXCELLENT", positioning: "CFTC_CORN_NONCOMM_NET" },
];

/**
 * Features for the day at `index` in the price series, using only numbers already public that day.
 * The traded price series itself is read up to `index`; weekly series obey their release lag.
 * Returns null when any feature is missing.
 */
export function buildFeatures(
  market: Market,
  data: Record<string, Point[]>,
  index: number,
  cfg: ScannerConfig,
): FeatureVector | null {
  const prices = data[market.price];
  const today = prices?.[index];
  if (!prices || !today) return null;
  const decisionDate = today.date;

  const weekly = (code: string) => visible(data[code] ?? [], cfg.releaseLagDays[code] ?? 0, decisionDate);

  const mShort = pctChange(prices, index, cfg.momentumShort);
  const mLong = pctChange(prices, index, cfg.momentumLong);
  const seasonal = seasonalDeviation(weekly(market.fundamental), decisionDate, cfg.seasonYears);
  const positioning = positioningPercentile(weekly(market.positioning), decisionDate, cfg.positioningYears);
  if (mShort === null || mLong === null || seasonal === null || positioning === null) return null;
  return { date: decisionDate, values: [mShort, mLong, seasonal, positioning] };
}
