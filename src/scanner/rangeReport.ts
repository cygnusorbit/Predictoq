import { LEVELS, type MarketResult } from "@/scanner/range";

/** Gate C report: markdown for the owner, CSV of every test day, and a short Telegram summary. Pure. */
const pct = (x: number, d = 1): string => `${(x * 100).toFixed(d)}%`;
const METHOD_NAME: Record<string, string> = {
  ewma: "EWMA volatility (0.94)",
  rolling: "20-day volatility",
  scaled: "scaled history",
  naive: "naive (unscaled history)",
};
const VERDICT_WORD = { pass: "PASS", weak: "WEAK", fail: "FAIL", "short history": "SHORT HISTORY (not counted)" } as const;

export function overallVerdict(results: MarketResult[]): "pass" | "fail" {
  return results.some((r) => r.verdict === "pass") ? "pass" : "fail";
}

export function buildRangeReport(results: MarketResult[], today: string): { markdown: string; csv: string; telegram: string } {
  const gate = overallVerdict(results);
  const md: string[] = [
    `# Gate C: range forecast test (${today})`,
    "",
    "Rules: `claude/predictor-gate-c.md` (fixed 2026-12-11, before this run). Spot prices from EIA; a forecast on day t uses prices up to day t only.",
    "Method chosen on the older 5 of the last 10 years; judged on the newer 5 years only. Coverage interval: 99% Wilson on about one independent case per h days.",
    "",
    `**Gate C: ${gate === "pass" ? "PASS (range alerts allowed for the markets that pass)" : "FAIL (no market passes)"}**`,
    "",
  ];
  for (const r of results) {
    md.push(`## ${r.market}: ${VERDICT_WORD[r.verdict]}`, "");
    if (r.verdict === "short history") {
      md.push(`Prices ${r.first ?? "-"} to ${r.last ?? "-"}: under 15 years, so it cannot be tested fairly.`, "");
      continue;
    }
    md.push(`Prices ${r.first} to ${r.last}. Choice period ${r.testFrom} to ${r.splitDate}; judged ${r.splitDate} to ${r.last}.`, "");
    md.push("| Horizon | Method chosen | Days judged | Score vs naive | 50% all / calm / volatile | 80% all / calm / volatile | Counts |", "| --- | --- | --- | --- | --- | --- | --- |");
    for (const h of r.horizons) {
      const cell = (level: number) =>
        (["all", "calm", "volatile"] as const)
          .map((g) => {
            const c = h.checks.find((x) => x.level === level && x.group === g)!;
            return `${pct(c.coverage)}${c.ok ? "" : " ✗"}`;
          })
          .join(" / ");
      md.push(`| ${h.h} day${h.h > 1 ? "s" : ""} | ${METHOD_NAME[h.method]} | ${h.judgedDays} | ${h.gain >= 0 ? "+" : ""}${pct(h.gain)} better${h.gainOk ? "" : " ✗"} | ${cell(0.5)} | ${cell(0.8)} | ${h.h === 20 ? "reported only" : "counts"} |`);
    }
    md.push("", "✗ = outside the 99% interval (coverage) or under the 5% score gain. Method scores on the choice period (lower is better):", "");
    for (const h of r.horizons) {
      md.push(`- ${h.h} day${h.h > 1 ? "s" : ""}: ${Object.entries(h.selection).map(([m, s]) => `${METHOD_NAME[m]} ${Number.isFinite(s) ? (s * 100).toFixed(3) : "-"}`).join(", ")}`);
    }
    md.push("");
  }
  md.push(
    "## What this means",
    "",
    gate === "pass"
      ? "Bands that follow today's volatility held their stated chance on unseen days, on calm and on volatile days, and were tighter than plain history. A range alert may say, for example, \"80% chance WTI closes between X and Y in 5 trading days\", with the case count and this test's coverage beside it. It never says which way the price will go."
      : "No market's bands held their stated chance on unseen days while beating plain history. No range alerts. The result is recorded, and the product stays with the data farm, lottery, builder and tools.",
    "",
    "Caveats: spot prices, not tradable futures; past coverage does not promise future coverage (live coverage is tracked and a type pauses itself if it drifts, Plan 15). Forecasting and analytics tool, not financial advice.",
    "",
  );

  const csv = ["market,horizon,method,date,ewma_vol,outcome,lo50,hi50,lo80,hi80,in50,in80"];
  for (const r of results) {
    for (const d of r.records) {
      csv.push([r.market, d.h, d.method, d.date, d.vol.toFixed(6), d.outcome.toFixed(6), ...LEVELS.flatMap((l) => [d.bands[l].lo.toFixed(6), d.bands[l].hi.toFixed(6)]), d.inside[0.5] ? 1 : 0, d.inside[0.8] ? 1 : 0].join(","));
    }
  }

  const telegram = [
    `Predictoq Gate C (range forecasts) ${today}: ${gate === "pass" ? "PASS" : "FAIL"}`,
    ...results.map((r) => {
      if (r.verdict === "short history") return `${r.market}: short history, not counted`;
      const five = r.horizons.find((h) => h.h === 5);
      const c80 = five?.checks.find((c) => c.level === 0.8 && c.group === "all");
      return `${r.market}: ${VERDICT_WORD[r.verdict]}${five && c80 ? ` (5-day 80% band held ${pct(c80.coverage)}, ${five.gain >= 0 ? "+" : ""}${pct(five.gain)} vs plain history)` : ""}`;
    }),
    "Full report in .patch-backups. Not financial advice.",
  ].join("\n");

  return { markdown: md.join("\n"), csv: csv.join("\n") + "\n", telegram };
}
