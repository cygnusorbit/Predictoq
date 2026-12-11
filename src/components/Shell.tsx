import type { CSSProperties, ReactNode } from "react";
import { LangSwitch } from "@/components/LangSwitch";
import { NavLink } from "@/components/NavLink";
import { BookIcon, ChartIcon, HomeIcon, TicketIcon, UserIcon } from "@/components/Icons";
import { formatChange, formatValue } from "@/lib/marketFormat";
import type { MarketRow } from "@/lib/marketData";
import type { Brand } from "@/lib/brand";
import { APP_VERSION } from "@/lib/version";
import type { Locale } from "@/lib/locale";
import type { TickerItem } from "@/lib/tickerFeed";
import type { T } from "@/lib/t";

type Props = {
  children: ReactNode;
  ticker: MarketRow[];
  notes?: TickerItem[];
  tickerScroll?: boolean;
  tickerSeconds?: number;
  brand: Brand;
  t: T;
  locale: Locale;
  showLang: boolean;
  showLottery?: boolean;
  showAdmin?: boolean;
  /** Side menu and phone tab bar (Settings > Site > "Main menu shows to"). */
  showMenu?: boolean;
  member?: { name: string } | null;
};

const TICKER_CODES = ["WTI_SPOT", "HENRY_HUB_SPOT", "ILLINOIS_CORN_CASH_CHICAGO", "CRUDE_STOCKS_US", "NATGAS_STORAGE_L48"];

export function Shell({ children, ticker, notes = [], tickerScroll = false, tickerSeconds = 40, brand, t, locale, showLang, showLottery = false, showAdmin = false, showMenu = true, member = null }: Props) {
  const items = TICKER_CODES.map((c) => ticker.find((r) => r.code === c)).filter((r): r is MarketRow => r !== undefined && r.last !== null);
  const tickerItems = items.map((r) => {
    const ch = formatChange(r.changePct);
    return (
      <span key={r.code}>
        <span className="muted">{t(`app.ticker.${r.code}`)}</span>
        <span className="num">{formatValue(r.last ?? 0)}</span>
        <span className={`num ${ch.dir === "flat" ? "muted" : ch.dir}`}>{ch.text}</span>
      </span>
    );
  });
  const tipItems = notes.map((tip) => (
    <span key={tip.id} className="tip">
      <span className={tip.kind === "update" ? "badge warn" : "badge info"}>{t(tip.kind === "update" ? "app.ticker.updateLabel" : "app.ticker.tipLabel")}</span>
      <span className="muted">{tip.text}</span>
    </span>
  ));
  return (
    <>
      <header className="topbar">
        <div className="brandstack">
          <NavLink href="/" exact>
            {brand.logoId !== null ? (
              <img className="logo" src={`/brand/logo?v=${brand.logoId}`} alt={brand.appName} />
            ) : (
              <span className="wordmark">{brand.appName}</span>
            )}
          </NavLink>
          <span className="appver">v{APP_VERSION}</span>
        </div>
        <span className="grow" />
        {showLang ? <LangSwitch locale={locale} label={t("app.lang.label")} /> : null}
        {showAdmin ? <NavLink href="/admin">{t("app.nav.admin")}</NavLink> : null}
        {member ? <NavLink href="/account">{member.name || t("app.nav.account")}</NavLink> : <NavLink href="/login">{t("app.nav.signIn")}</NavLink>}
      </header>
      {items.length > 0 ? (
        <div className={tickerScroll ? "ticker scrolling" : "ticker"} aria-label="Key numbers" style={tickerScroll ? ({ "--ticker-seconds": `${tickerSeconds}s` } as CSSProperties) : undefined}>
          {tickerScroll ? (
            <div className="tickertrack">
              <div className="tickerset">{tickerItems}{tipItems}</div>
              <div className="tickerset" aria-hidden="true">{tickerItems}{tipItems}</div>
            </div>
          ) : (
            tickerItems
          )}
        </div>
      ) : null}
      <div className={showMenu ? "layout" : "layout nomenu"}>
        {showMenu ? (
          <aside className="sidebar">
            <nav className="sidenav" aria-label="Sections">
              <NavLink href="/" exact>{t("app.nav.home")}</NavLink>
              <NavLink href="/markets">{t("app.nav.markets")}</NavLink>
              <NavLink href="/library">{t("app.nav.library")}</NavLink>
              {showLottery ? <NavLink href="/lottery">{t("app.nav.lottery")}</NavLink> : null}
            </nav>
          </aside>
        ) : null}
        <main className="main">
          {children}
          <p className="footer">{t("app.disclaimer")}</p>
        </main>
      </div>
      {showMenu ? (
        <nav className="tabbar" aria-label="Tabs">
          <NavLink href="/" exact><HomeIcon />{t("app.nav.home")}</NavLink>
          <NavLink href="/markets"><ChartIcon />{t("app.nav.markets")}</NavLink>
          <NavLink href="/library"><BookIcon />{t("app.nav.library")}</NavLink>
          {showLottery ? <NavLink href="/lottery"><TicketIcon />{t("app.nav.lottery")}</NavLink> : null}
          {member ? <NavLink href="/account"><UserIcon />{t("app.nav.account")}</NavLink> : <NavLink href="/login"><UserIcon />{t("app.nav.signIn")}</NavLink>}
        </nav>
      ) : null}
    </>
  );
}
