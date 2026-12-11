import type { CSSProperties, ReactNode } from "react";
import { LotteryBalls } from "@/components/LotteryBalls";
import { COUNTRY_OF, numberGame } from "@/lib/lottery/countries";
import { formatAmount, type DrawView } from "@/lib/lottery/view";
import type { T } from "@/lib/t";

const FILLED = new Set(["main"]);
const TOP = ["first", "second", "third"];

/** How many equal columns a row of numbers gets, so it fills the card: 10 become 5 + 5, up to 7 stay on one row. */
const columnsFor = (count: number): number => (count > 7 ? 5 : Math.max(1, count));

/** One draw: number or date, prize numbers by tier, optional extra rows underneath. */
export function DrawBlock({ draw, t, children }: { draw: DrawView; t: T; children?: ReactNode }) {
  const jackpot = formatAmount(draw.jackpot);
  const top = TOP.flatMap((k) => draw.tiers.filter((tr) => tr.tier === k));
  const rest = draw.tiers.filter((tr) => !TOP.includes(tr.tier));
  const mainTier = draw.tiers.find((tr) => tr.tier === "main");
  const rule = numberGame(draw.gameCode);
  const extraTier = rule ? draw.tiers.find((tr) => tr.tier === rule.bonusTier) : undefined;
  const tiles = rule !== undefined && mainTier !== undefined;
  return (
    <div className="drawrow">
      <div className="drawhead">
        {draw.gameCode === "th_glo" ? (
          <strong>{draw.drawDate}</strong>
        ) : (
          <>
            <strong>{t("app.lottery.drawNo", { no: draw.drawKey })}</strong>
            <span className="muted">{draw.drawDate}</span>
          </>
        )}
        {jackpot ? <span className="muted">{t(COUNTRY_OF[draw.gameCode] === "my" ? "app.lottery.jackpotMy" : "app.lottery.jackpot", { amount: jackpot })}</span> : null}
        {draw.archive ? <span className="badge warn">{t("app.lottery.archiveBadge")}</span> : null}
      </div>
      {tiles ? (
        <div
          className={rule.pick > 6 ? "drawtiles dense" : "drawtiles"}
          style={{ "--cols": rule.pick, "--extras": rule.bonus } as CSSProperties}
          role="img"
          aria-label={`${mainTier.values.join(" ")}${extraTier ? ` + ${extraTier.values.join(" ")}` : ""}`}
        >
          {mainTier.values.map((v, i) => <span key={`${v}-${i}`} className="dtile" aria-hidden="true">{v}</span>)}
          {extraTier ? (
            <>
              <span className="tplus" aria-hidden="true">+</span>
              {extraTier.values.map((v, i) => <span key={`${v}-${i}`} className="dtile extra" aria-hidden="true">{v}</span>)}
            </>
          ) : null}
        </div>
      ) : null}
      {!tiles && top.length > 0 ? (
        <div className="toprow">
          {top.map((tr) => (
            <div className="topprize" key={tr.tier}>
              <span className="tierlabel muted">{t(`app.lottery.tier.${tr.tier}`)}</span>
              <LotteryBalls values={tr.values} filled={FILLED.has(tr.tier)} />
            </div>
          ))}
        </div>
      ) : null}
      {(tiles ? [] : rest).map((tr) => (
        <div className={tr.tier === "additional" ? "tierrow extrarow" : "tierrow"} key={tr.tier} style={{ "--n": columnsFor(tr.values.length) } as CSSProperties}>
          <span className="tierlabel muted">{t(`app.lottery.tier.${tr.tier}`)}</span>
          <LotteryBalls values={tr.values} filled={FILLED.has(tr.tier)} />
        </div>
      ))}
      {children}
    </div>
  );
}
