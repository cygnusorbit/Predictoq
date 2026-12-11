import Link from "next/link";
import { MarketTable } from "@/components/MarketTable";
import { getMarketRows } from "@/lib/marketData";
import { GROUPS } from "@/lib/marketFormat";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { starState } from "@/lib/dashboard/stars";
import { starLabels } from "@/lib/dashboard/starLabels";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function MarketsPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const [s, t] = await Promise.all([getSettingValues(), getT()]);
  if (s["modules.markets"] !== "1") {
    return (
      <div className="panel">
        <h2>{t("app.off.title")}</h2>
        <p className="muted">{t("app.off.text")}</p>
      </div>
    );
  }
  const [rows, stars] = await Promise.all([getMarketRows(), starState()]);
  const active = GROUPS.find((g) => g === tab);
  const shown = active ? rows.filter((r) => r.group === active) : rows;
  return (
    <div className="stack">
      <h1>{t("app.markets.title")}</h1>
      <section className="panel">
        <nav className="tabs" aria-label="Groups">
          <Link href="/markets" aria-current={active ? undefined : "page"}>{t("app.markets.all")}</Link>
          {GROUPS.map((g) => (
            <Link key={g} href={`/markets?tab=${g}`} aria-current={active === g ? "page" : undefined}>{t(`app.groups.${g}`)}</Link>
          ))}
        </nav>
        <MarketTable rows={shown} sparklines={s["site.sparklines"] === "1"} t={t} stars={{ state: stars, next: active ? `/markets?tab=${active}` : "/markets", labels: starLabels(t), column: tr(t, "app.star.column", "Follow") }} />
      </section>
    </div>
  );
}
