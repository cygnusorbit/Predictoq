import Link from "next/link";
import { LotteryGameCard } from "@/components/LotteryGameCard";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { ALL_GAMES, COUNTRIES, findCountry } from "@/lib/lottery/countries";
import { gameAccessAll, lotteryAccess } from "@/lib/lottery/access";
import { getGameCards } from "@/lib/lottery/cards";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ country?: string }> };

export default async function LotteryPage({ searchParams }: Props) {
  const { country } = await searchParams;
  const [access, t] = await Promise.all([lotteryAccess(), getT()]);
  if (access === "off") return <LotteryOff t={t} />;
  const active = country === undefined ? undefined : findCountry(country);
  const gameSwitch = await gameAccessAll();
  const games = (active ? active.games : ALL_GAMES).filter((g) => gameSwitch[g] !== "off");
  const cards = await getGameCards(games);
  return (
    <div className="stack">
      <h1>{t("app.lottery.title")}</h1>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <nav className="tabs" aria-label={t("app.lottery.countryFilter")}>
        <Link href="/lottery" aria-current={active ? undefined : "page"}>{t("app.lottery.tabAll")}</Link>
        {COUNTRIES.map((c) => (
          <Link key={c.slug} href={`/lottery?country=${c.slug}`} aria-current={active?.slug === c.slug ? "page" : undefined}>
            {t(`app.lottery.countries.${c.slug}`)}
          </Link>
        ))}
      </nav>
      <div className="grid two">
        {cards.map((card) => (
          <LotteryGameCard key={card.code} card={card} access={gameSwitch[card.code]} t={t} />
        ))}
      </div>
      <p className="muted">{t("app.lottery.intro")}</p>
    </div>
  );
}
