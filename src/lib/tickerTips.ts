export type TickerTip = { kind: "tip" | "update"; key: string };

type Context = { lottery: boolean; malaysia: boolean };

/** Tips and updates shown after the numbers in the scrolling ticker. A tip about a page only appears when that page is on. */
export function tickerTips({ lottery, malaysia }: Context): TickerTip[] {
  const tips: TickerTip[] = [
    { kind: "tip", key: "markets" },
    { kind: "tip", key: "library" },
  ];
  if (lottery) tips.push({ kind: "tip", key: "lotterySearch" });
  if (lottery && malaysia) tips.push({ kind: "update", key: "malaysia" });
  return tips;
}
