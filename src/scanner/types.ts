export type Point = { date: string; value: number };

export type Direction = "long" | "short";

export type ScannerConfig = {
  /** Minimum similar past days before a claim counts. */
  minCases: number;
  /** Years of past days to match against, or "all". */
  windowYears: number | "all";
  /** Share of past days (0 to 1) that count as similar. */
  similarShare: number;
  /** A claim must beat the base rate by this much (fraction, 0.2 = 20 points). */
  baseRateMargin: number;
  /** Years of recent days used as the unseen test period. */
  testYears: number;
  targets: number[];
  holds: number[];
  /** Near-miss band, as fractions of accuracy. */
  nearMissLow: number;
  nearMissHigh: number;
  /** Alert bar (0.9 = 90%) and which figure it applies to. */
  threshold: number;
  thresholdOn: "raw" | "lowerBound";
  /** Upper end of the alert range (1 = no upper limit). A claim above it is logged but not alerted. */
  thresholdMax: number;
  /** Years of price history a market needs before it may fire signals. */
  minHistoryYears: number;
  momentumShort: number;
  momentumLong: number;
  seasonYears: number;
  positioningYears: number;
  /** Per-series days between obsDate and the number becoming public. */
  releaseLagDays: Record<string, number>;
  /** Round-trip cost in percent of price, per market default. */
  costPct: number;
  /** z for the Wilson bound (1.96 = 95%). */
  z: number;
  /**
   * "same": pick the target and hold and report accuracy on the same similar days.
   * "split": pick on the older half of the similar days, report accuracy from the newer half.
   */
  selection: "same" | "split";
  /** "base": momentum, seasonal storage, positioning level. "extended" adds basis, spread, positioning change, storage surprise. */
  featureSet: "base" | "extended";
  /** "pct": targets are percent of price. "vol": targets are multiples of trailing volatility times sqrt(hold). */
  targetMode: "pct" | "vol";
  /** Target grid for "vol" mode (multiples). */
  volTargets: number[];
  /** Daily changes used for trailing volatility. */
  volWindow: number;
  /** Weeks used for the positioning change feature. */
  positioningChangeWeeks: number;
  /** One line telling readers what the price series is. Printed in the report. */
  priceNote: string;
};
