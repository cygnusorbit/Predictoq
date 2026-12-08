import Link from "next/link";
import { MarketTable } from "@/components/MarketTable";
import { getMarketRows } from "@/lib/marketData";
import { GROUPS } from "@/lib/marketFormat";
import { getSettingValues } from "@/lib/settings";
import { t } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function MarketsPage({ searchParams }: Props) {
  const { tab } = await searchParams;
  const s = await getSettingValues();
  if (s["modules.markets"] !== "1") {
    return (
      <div className="panel">
        <h2>{t("app.off.title")}</h2>
        <p className="muted">{t("app.off.text")}</p>
      </div>
    );
  }
  const rows = await getMarketRows();
  const active = GROUPS.find((g) => g === tab);
  const shown = active ? rows.filter((r) => r.group === active) : rows;
  return (
    <div className="stack">
      <h1>{t("app.markets.title")}</h1>
      <section className="panel">
        <nav className="tabs" aria-label="Groups">
          <Link href="/markets" aria-current={active ? undefined : "page"}>{t("app.markets.all")}</Link>
          {GROUPS.map((g) => (
            <Link key={g} href={`/markets?tab=${g}`} aria-current={active === g ? "page" : undefined}>{g}</Link>
          ))}
        </nav>
        <MarketTable rows={shown} sparklines={s["site.sparklines"] === "1"} />
      </section>
      <p className="disclaimer">{t("app.disclaimer")}</p>
    </div>
  );
}
