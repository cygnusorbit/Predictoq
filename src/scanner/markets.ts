import { visible } from "@/scanner/availability";
import { pctChange, positioningChange, positioningPercentile, seasonalDeviation, storageSurprise } from "@/scanner/features";
import type { Point, ScannerConfig } from "@/scanner/types";

export type Market = {
  code: string;
  /** Series traded (daily price). */
  price: string;
  /** Weekly or seasonal fundamental (inventory, storage or crop condition). */
  fundamental: string;
  /** Weekly CFTC non-commercial net position. */
  positioning: string;
  /** Needed for the extended inputs: the raw spot series, front and second month futures, and open interest. */
  spot?: string;
  future1?: string;
  future2?: string;
  openInterest?: string;
};

export type FeatureVector = {
  date: string;
  /**
   * Momentum short, momentum long, seasonal deviation, positioning percentile.
   * The extended set adds basis, calendar spread, positioning change and storage surprise.
   */
  values: number[];
};

const dateIndexCache = new WeakMap<Point[], Map<string, number>>();

/** Value of a series on an exact date, or null. Index maps are cached per series array. */
function valueOn(points: Point[] | undefined, date: string): number | null {
  if (!points) return null;
  let map = dateIndexCache.get(points);
  if (!map) {
    map = new Map(points.map((p, i) => [p.date, i]));
    dateIndexCache.set(points, map);
  }
  const i = map.get(date);
  return i === undefined ? null : points[i]!.value;
}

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
  if (cfg.featureSet !== "extended") return { date: decisionDate, values: [mShort, mLong, seasonal, positioning] };

  if (!market.spot || !market.future1 || !market.future2 || !market.openInterest) return null;
  const spot = valueOn(data[market.spot], decisionDate);
  const f1 = valueOn(data[market.future1], decisionDate);
  const f2 = valueOn(data[market.future2], decisionDate);
  if (spot === null || f1 === null || f2 === null || f1 <= 0) return null;
  const basis = ((f1 - spot) / f1) * 100;
  const spread = ((f2 - f1) / f1) * 100;
  const posChange = positioningChange(weekly(market.positioning), weekly(market.openInterest), decisionDate, cfg.positioningChangeWeeks);
  const surprise = storageSurprise(weekly(market.fundamental), decisionDate, cfg.seasonYears);
  if (posChange === null || surprise === null) return null;
  return { date: decisionDate, values: [mShort, mLong, seasonal, positioning, basis, spread, posChange, surprise] };
}

/**
 * Markets for the futures test. The traded price is the roll-adjusted front-month index, built in the script
 * and stored in data under the code in `price`. Corn is left out: EIA has no corn futures.
 */
export const FUTURES_MARKETS: Market[] = [
  {
    code: "WTI_FUT",
    price: "WTI_FUT_ADJ",
    fundamental: "CRUDE_STOCKS_US",
    positioning: "CFTC_WTI_NONCOMM_NET",
    spot: "WTI_SPOT",
    future1: "FUT_WTI_C1",
    future2: "FUT_WTI_C2",
    openInterest: "CFTC_WTI_OPEN_INTEREST",
  },
  {
    code: "HENRY_HUB_FUT",
    price: "HENRY_HUB_FUT_ADJ",
    fundamental: "NATGAS_STORAGE_L48",
    positioning: "CFTC_NATGAS_NONCOMM_NET",
    spot: "HENRY_HUB_SPOT",
    future1: "FUT_HH_C1",
    future2: "FUT_HH_C2",
    openInterest: "CFTC_NATGAS_OPEN_INTEREST",
  },
];
