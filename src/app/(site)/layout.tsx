import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { getCurrentMember } from "@/lib/auth/member";
import { menuVisible } from "@/lib/auth/memberRules";
import { siteParts } from "@/lib/site/parts";
import { getBrand } from "@/lib/brand";
import { runScheduledSoon } from "@/lib/builder/scheduler";
import { gameAccessAll } from "@/lib/lottery/access";
import { getMarketRows } from "@/lib/marketData";
import { getSettingValues } from "@/lib/settings";
import { getLocale } from "@/lib/t";
import { getTranslator } from "@/lib/i18n";
import { tickerItems } from "@/lib/tickerFeed";
import { listNotes } from "@/lib/tickerNotesDb";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  // Scheduled pages and posts go live here, at most once a minute (no extra cron job needed on shared hosting).
  await runScheduledSoon();
  const [s, brand, locale] = await Promise.all([getSettingValues(), getBrand(), getLocale()]);
  const t = getTranslator(locale);
  if (s["site.maintenance"] === "1") {
    return (
      <div className="panel maintenance">
        <h1>{t("app.maintenance.title")}</h1>
        <p className="muted">{t("app.maintenance.text")}</p>
      </div>
    );
  }
  const ticker = s["site.ticker"] === "1" ? await getMarketRows() : [];
  const member = await getCurrentMember();
  // A team member signed in to /admin counts as signed in here too.
  const showAdmin = member?.kind === "team";
  const showMenu = menuVisible(s["site.menuAudience"], member !== null);
  const parts = await siteParts(member, locale, s["modules.lottery"] === "1" || showAdmin);
  const gameSwitch = await gameAccessAll();
  const notes =
    s["site.tickerScroll"] === "1" && s["site.tickerTips"] === "1"
      ? tickerItems({
          rows: await listNotes(),
          locale,
          today: new Date().toISOString().slice(0, 10),
          lottery: s["modules.lottery"] === "1",
          malaysia: gameSwitch.my_magnum_4d === "on" || gameSwitch.my_magnum_life === "on" || gameSwitch.my_magnum_mgold === "on" || gameSwitch.my_magnum_jackpot_gold === "on",
          builtIn: (tip) => t(`app.ticker.tips.${tip.key}`),
        })
      : [];
  return (
    <Shell ticker={ticker} notes={notes} tickerScroll={s["site.tickerScroll"] === "1"} tickerSeconds={Number(s["site.tickerSeconds"]) || 40} brand={brand} t={t} locale={locale} showLang={s["lang.th"] === "1"} showLottery={s["modules.lottery"] === "1" || showAdmin} showDashboard={member !== null && s["dashboard.on"] === "1"} showAdmin={showAdmin} showMenu={showMenu} member={member ? { name: member.name } : null} mainItems={parts.mainItems} footerItems={parts.footerItems} headerArea={parts.headerArea} footerArea={parts.footerArea}>
      {children}
    </Shell>
  );
}
