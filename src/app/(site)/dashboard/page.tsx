import Link from "next/link";
import { notFound } from "next/navigation";
import { DrawBlock } from "@/components/DrawBlock";
import { FavoriteStar } from "@/components/FavoriteStar";
import { MarketTable } from "@/components/MarketTable";
import { OfficialSource } from "@/components/OfficialSource";
import { Toggle } from "@/components/Toggle";
import { tr } from "@/lib/adminT";
import { requireMember } from "@/lib/auth/member";
import { daysSince, OVERVIEW_ROWS, type DashWidget } from "@/lib/dashboard/rules";
import { starKey } from "@/lib/dashboard/starKey";
import { starLabels } from "@/lib/dashboard/starLabels";
import { starState } from "@/lib/dashboard/stars";
import { getLayout, listFavorites } from "@/lib/dashboard/store";
import { gameAccessAll, lotteryAccess } from "@/lib/lottery/access";
import { ALL_GAMES, COUNTRY_OF } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";
import { getRecentDraws } from "@/lib/lottery/read";
import { getMarketRows, type MarketRow } from "@/lib/marketData";
import { gameOfListKey } from "@/lib/myNumbers/rules";
import { readAllLists } from "@/lib/myNumbers/store";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { resetLayoutAction, saveLayoutAction } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; reset?: string }> };

/** My Dashboard (Phase A4): the signed-in person's stars, saved numbers, a market overview and data health. */
export default async function DashboardPage({ searchParams }: Props) {
  const [member, s, t, sp] = await Promise.all([requireMember("/dashboard"), getSettingValues(), getT(), searchParams]);
  if (s["dashboard.on"] !== "1") notFound();
  const [layout, favs, lists, rows, stars, lottery, gameSwitch] = await Promise.all([
    getLayout(member.id),
    listFavorites(member.id),
    readAllLists(member.id),
    getMarketRows(),
    starState(),
    lotteryAccess(),
    gameAccessAll(),
  ]);
  const labels = starLabels(t);
  const sparklines = s["site.sparklines"] === "1";
  const gameOn = (g: GameCode) => lottery !== "off" && gameSwitch[g] !== "off";
  const starredRows = favs.filter((f) => f.kind === "series").map((f) => rows.find((r) => r.code === f.ref)).filter((r): r is MarketRow => r !== undefined);
  const starredGames = favs.filter((f) => f.kind === "lottery").map((f) => f.ref as GameCode).filter(gameOn);
  const latest = await Promise.all(starredGames.map(async (g) => ({ code: g, draw: (await getRecentDraws(g, 1))[0] })));
  const tableStars = { state: stars, next: "/dashboard", labels, column: tr(t, "app.star.column", "Follow") };
  const names: Record<DashWidget, string> = {
    favorites: tr(t, "app.dash.favorites", "My stars"),
    myNumbers: tr(t, "app.dash.myNumbers", "My numbers"),
    markets: tr(t, "app.dash.markets", "Market overview"),
    health: tr(t, "app.dash.health", "Data health"),
  };
  const today = new Date().toISOString().slice(0, 10);

  const widget = (id: DashWidget) => {
    if (id === "favorites") {
      return (
        <section key={id} className="panel stack wide">
          <h2>{names.favorites}</h2>
          {starredRows.length === 0 && latest.length === 0 ? (
            <div className="empty">
              {tr(t, "app.dash.noStars", "Star a market or a lottery game to see it here.")} <Link href="/markets">{tr(t, "app.dash.openMarkets", "Open Markets")}</Link>
              {lottery !== "off" ? <> · <Link href="/lottery">{tr(t, "app.dash.openLottery", "Open Lottery")}</Link></> : null}
            </div>
          ) : null}
          {starredRows.length > 0 ? <MarketTable rows={starredRows} sparklines={sparklines} t={t} stars={tableStars} /> : null}
          {latest.length > 0 ? (
            <div className="grid two">
              {latest.map(({ code, draw }) => (
                <div key={code} className="stack">
                  <div className="titlerow">
                    <h3><Link href={`/lottery/game/${code}`}>{t(`app.lottery.games.${code}`)}</Link></h3>
                    <FavoriteStar kind="lottery" refCode={code} initial signedIn next="/dashboard" name={t(`app.lottery.games.${code}`)} labels={labels} />
                  </div>
                  {draw ? <DrawBlock draw={draw} t={t} /> : <div className="empty">{t("app.lottery.noDraws")}</div>}
                  <OfficialSource code={code} t={t} compact />
                </div>
              ))}
            </div>
          ) : null}
          {latest.length > 0 ? <p className="disclaimer">{t("app.lottery.fun")}</p> : null}
        </section>
      );
    }
    if (id === "myNumbers") {
      const shown = lists.map((l) => ({ ...l, game: gameOfListKey(l.key, ALL_GAMES) as GameCode | null })).filter((l) => l.game !== null && gameOn(l.game));
      return (
        <section key={id} className="panel stack">
          <h2>{names.myNumbers}</h2>
          {shown.length === 0 ? <div className="empty">{tr(t, "app.dash.noNumbers", "Numbers you add in a lottery number search show here, on every device.")}</div> : null}
          {shown.map((l) => (
            <div key={l.key} className="stack">
              <Link href={`/lottery/game/${l.game}`}><strong>{t(`app.lottery.games.${l.game}`)}</strong></Link>
              <div className="row">{l.items.map((n) => <span key={n} className="numpill">{n}</span>)}</div>
            </div>
          ))}
        </section>
      );
    }
    if (id === "markets") {
      return (
        <section key={id} className="panel stack wide">
          <div className="row">
            <h2 className="grow">{names.markets}</h2>
            {s["modules.markets"] === "1" ? <Link className="btn" href="/markets">{t("app.home.viewAll")}</Link> : null}
          </div>
          <MarketTable rows={rows.slice(0, OVERVIEW_ROWS)} sparklines={false} t={t} stars={tableStars} />
        </section>
      );
    }
    // Data health: for each source behind the person's markets (stars first, else all), the newest data and its age.
    const base = starredRows.length > 0 ? starredRows : rows;
    const bySource = new Map<string, { latest: string | null; schedule: string }>();
    for (const r of base) {
      const cur = bySource.get(r.sourceName);
      if (!cur || (r.latestDate ?? "") > (cur.latest ?? "")) bySource.set(r.sourceName, { latest: r.latestDate, schedule: r.schedule });
    }
    return (
      <section key={id} className="panel stack">
        <h2>{names.health}</h2>
        <p className="muted pb-small">{tr(t, "app.dash.healthNote", "Newest data from each source behind your markets, and how many days old it is.")}</p>
        {bySource.size === 0 ? <div className="empty">{t("app.markets.empty")}</div> : null}
        <ul className="healthlist">
          {[...bySource.entries()].map(([name, v]) => {
            const age = daysSince(v.latest, today);
            return (
              <li key={name}>
                <span><strong>{name}</strong><div className="muted pb-small">{v.schedule}</div></span>
                <span className="num">{age === null ? "-" : tr(t, "app.dash.daysOld", "{n} days old", { n: age })}<div className="muted pb-small">{v.latest ?? "-"}</div></span>
              </li>
            );
          })}
        </ul>
        <Link href="/library">{t("app.nav.library")}</Link>
      </section>
    );
  };

  const shown = layout.filter((e) => e.on);
  return (
    <div className="stack">
      <h1>{tr(t, "app.dash.title", "My Dashboard")}</h1>
      <p className="muted">{tr(t, "app.dash.intro", "Hello {name}. Your stars and saved numbers, the same on every device.", { name: member.name })}</p>
      {sp.reset === "1" ? <div className="notice good" role="status">{tr(t, "app.dash.wasReset", "Your dashboard is back to the standard layout. Your stars are kept.")}</div> : null}
      {shown.length === 0 ? <div className="empty">{tr(t, "app.dash.allHidden", "Every widget is hidden. Switch some on in Customize below.")}</div> : null}
      <div className="dashgrid">{shown.map((e) => widget(e.id))}</div>
      <details className="panel stack dashcustom" id="customize" open={sp.saved === "1" ? true : undefined}>
        <summary><strong>{tr(t, "app.dash.customize", "Customize")}</strong></summary>
        {sp.saved === "1" ? <div className="notice good" role="status">{tr(t, "app.dash.saved", "Saved.")}</div> : null}
        <form action={saveLayoutAction} className="stack">
          <ul>
            {layout.map((e, i) => (
              <li key={e.id}>
                <span>{names[e.id]}</span>
                <button type="submit" name="move" value={`${e.id}:up`} className="btn" disabled={i === 0} aria-label={tr(t, "app.dash.moveUp", "Move {name} up", { name: names[e.id] })}>↑</button>
                <button type="submit" name="move" value={`${e.id}:down`} className="btn" disabled={i === layout.length - 1} aria-label={tr(t, "app.dash.moveDown", "Move {name} down", { name: names[e.id] })}>↓</button>
                <Toggle name={`on_${e.id}`} label={tr(t, "app.dash.showWidget", "Show {name}", { name: names[e.id] })} defaultChecked={e.on} />
              </li>
            ))}
          </ul>
          <div className="row">
            <button type="submit" className="btn primary">{tr(t, "app.dash.save", "Save layout")}</button>
          </div>
        </form>
        <form action={resetLayoutAction}>
          <button type="submit" className="btn">{tr(t, "app.dash.reset", "Reset my dashboard")}</button>
        </form>
      </details>
    </div>
  );
}
