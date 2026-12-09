import type { CSSProperties, ReactNode } from "react";
import { LotteryBalls } from "@/components/LotteryBalls";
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
  const extraTier = draw.tiers.find((tr) => tr.tier === "additional");
  const tiles = draw.gameCode === "sg_toto" && mainTier !== undefined;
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
        {jackpot ? <span className="muted">{t("app.lottery.jackpot", { amount: jackpot })}</span> : null}
      </div>
      {tiles ? (
        <div className="drawtiles" role="img" aria-label={`${mainTier.values.join(" ")}${extraTier ? ` + ${extraTier.values[0]}` : ""}`}>
          {mainTier.values.map((v, i) => <span key={`${v}-${i}`} className="dtile" aria-hidden="true">{v}</span>)}
          {extraTier ? (
            <>
              <span className="tplus" aria-hidden="true">+</span>
              <span className="dtile extra" aria-hidden="true">{extraTier.values[0]}</span>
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
