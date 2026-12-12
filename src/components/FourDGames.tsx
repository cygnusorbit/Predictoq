"use client";

import { BirthdayFinder, type BirthdayLabels } from "@/components/BirthdayFinder";
import { isFourDigits, pad, storeKeyFor, type Choice } from "@/components/FourDSearch";
import { ReplayList, type ReplayLabels } from "@/components/ReplayList";
import { SpotTheDraw, type SpotLabels } from "@/components/SpotTheDraw";
import { useMyNumbers } from "@/components/useMyNumbers";
import { MAX_ITEMS } from "@/lib/myNumbers/rules";

/** Text shared by the three games. Templates keep their {placeholders}. */
export type GameCommonLabels = { signIn: string; failed: string; note: string; drawNo: string; found: string; foundOne: string; none: string };
export type GameTierLabels = { first: string; second: string; third: string; starter: string; consolation: string };

type Props = {
  game: string;
  drawHref: string;
  minYear: number;
  maxYear: number;
  replayMax: number;
  months: string[];
  labels: { common: GameCommonLabels; tiers: GameTierLabels; replay: ReplayLabels; spot: SpotLabels; birthday: BirthdayLabels };
};

/**
 * The three games of a 4D Games page. One "My numbers" list (the same one as the number search on the
 * Results page) is shared here, so a birthday added below shows up in Replay my list straight away.
 */
export function FourDGames({ game, drawHref, minYear, maxYear, replayMax, months, labels }: Props) {
  const [saved, setSaved] = useMyNumbers(storeKeyFor(game), isFourDigits);
  const add = (number: string) => setSaved((s) => (s.includes(number) ? s : [number, ...s].slice(0, MAX_ITEMS)));
  const years: Choice[] = Array.from({ length: Math.max(1, maxYear - minYear + 1) }, (_, i) => {
    const y = String(maxYear - i);
    return { value: y, text: y };
  });
  const tierText: Record<string, string> = { ...labels.tiers, special: labels.tiers.starter };
  return (
    <>
      <ReplayList game={game} drawHref={drawHref} saved={saved} max={replayMax} years={years} minYear={minYear} maxYear={maxYear} labels={labels.replay} common={labels.common} tiers={tierText} />
      <SpotTheDraw game={game} drawHref={drawHref} labels={labels.spot} common={labels.common} tiers={labels.tiers} />
      <BirthdayFinder
        game={game}
        drawHref={drawHref}
        minYear={minYear}
        maxYear={maxYear}
        months={months.map((text, i) => ({ value: pad(i + 1), text }))}
        saved={saved}
        full={saved.length >= MAX_ITEMS}
        onAdd={add}
        labels={labels.birthday}
        common={labels.common}
        tiers={tierText}
      />
    </>
  );
}
