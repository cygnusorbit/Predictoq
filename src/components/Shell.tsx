import type { ReactNode } from "react";
import { NavLink } from "@/components/NavLink";
import { BookIcon, ChartIcon, HomeIcon, UserIcon } from "@/components/Icons";
import { formatChange, formatValue } from "@/lib/marketFormat";
import type { MarketRow } from "@/lib/marketData";
import { t } from "@/lib/t";

type Props = { children: ReactNode; ticker: MarketRow[] };

const TICKER_CODES = ["WTI_SPOT", "HENRY_HUB_SPOT", "ILLINOIS_CORN_CASH_CHICAGO", "CRUDE_STOCKS_US", "NATGAS_STORAGE_L48"];

export function Shell({ children, ticker }: Props) {
  const items = TICKER_CODES.map((c) => ticker.find((r) => r.code === c)).filter((r): r is MarketRow => r !== undefined && r.last !== null);
  return (
    <>
      <header className="topbar">
        <NavLink href="/" exact>
          <span className="wordmark">Predict<b>oq</b></span>
        </NavLink>
        <nav className="topnav" aria-label="Main">
          <NavLink href="/markets">{t("app.nav.markets")}</NavLink>
          <NavLink href="/library">{t("app.nav.library")}</NavLink>
        </nav>
        <span className="grow" />
        <NavLink href="/login">{t("app.nav.account")}</NavLink>
      </header>
      {items.length > 0 ? (
        <div className="ticker" aria-label="Key numbers">
          {items.map((r) => {
            const ch = formatChange(r.changePct);
            return (
              <span key={r.code}>
                <span className="muted">{r.name.split(" (")[0]?.split(",")[0]}</span>
                <span className="num">{formatValue(r.last ?? 0)}</span>
                <span className={`num ${ch.dir === "flat" ? "muted" : ch.dir}`}>{ch.text}</span>
              </span>
            );
          })}
        </div>
      ) : null}
      <div className="layout">
        <aside className="sidebar">
          <nav className="sidenav" aria-label="Sections">
            <NavLink href="/" exact>{t("app.nav.home")}</NavLink>
            <NavLink href="/markets">{t("app.nav.markets")}</NavLink>
            <NavLink href="/library">{t("app.nav.library")}</NavLink>
          </nav>
        </aside>
        <main className="main">
          {children}
          <p className="footer">{t("app.disclaimer")}</p>
        </main>
      </div>
      <nav className="tabbar" aria-label="Tabs">
        <NavLink href="/" exact><HomeIcon />{t("app.nav.home")}</NavLink>
        <NavLink href="/markets"><ChartIcon />{t("app.nav.markets")}</NavLink>
        <NavLink href="/library"><BookIcon />{t("app.nav.library")}</NavLink>
        <NavLink href="/login"><UserIcon />{t("app.nav.account")}</NavLink>
      </nav>
    </>
  );
}
