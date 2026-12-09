import Link from "next/link";
import { notFound } from "next/navigation";
import { DrawBlock } from "@/components/DrawBlock";
import { Pager } from "@/components/DrawHistoryControls";
import { DrawSelect } from "@/components/DrawSelect";
import { FourDResultBox } from "@/components/FourDResultBox";
import { FourDSearch } from "@/components/FourDSearch";
import { FrequencyGrid } from "@/components/FrequencyGrid";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { OfficialSource } from "@/components/OfficialSource";
import { TotoResult } from "@/components/TotoResult";
import { CHANCE_ONE_IN, COUNTRY_OF, GAME_SLUG, gameFromParam } from "@/lib/lottery/countries";
import { lotteryAccess } from "@/lib/lottery/access";
import { getDrawByKey, getDrawCount, getDrawKeyByDate, getDrawList, getDrawRange, getNeighbourKeys, getRecentDraws, getTotoFrequency } from "@/lib/lottery/read";
import { PAGE_TIERS, formatAmount, formatDrawDate, frequencyCells, parseFind, parsePage, yearsBetween } from "@/lib/lottery/view";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ game: string }>; searchParams: Promise<{ draw?: string; find?: string; page?: string; hit?: string; ord?: string }> };

const HISTORY = 15;
const COLUMNS = 3;
const ROWS_PER_PAGE = 1;
const OPTIONS = 10;

export default async function GamePage({ params, searchParams }: Props) {
  const [{ game }, { draw, find, page: pageRaw, hit, ord }] = await Promise.all([params, searchParams]);
  const code = gameFromParam(game);
  if (!code) notFound();
  const [access, t] = await Promise.all([lotteryAccess(), getT()]);
  if (access === "off") return <LotteryOff t={t} />;

  const [draws, total, list, range] = await Promise.all([getRecentDraws(code, HISTORY, PAGE_TIERS[code]), getDrawCount(code), getDrawList(code, OPTIONS), getDrawRange(code)]);
  const query = find ? parseFind(find) : null;
  const wantedKey = query ? (query.kind === "date" ? await getDrawKeyByDate(code, query.date) : query.key) : (draw ?? null);
  const picked = wantedKey ? (draws.find((d) => d.drawKey === wantedKey) ?? (await getDrawByKey(code, wantedKey, PAGE_TIERS[code]))) : null;
  const findFailed = Boolean(find && find.trim() !== "" && !picked);
  const shown = picked ?? draws[0];
  const near = shown ? await getNeighbourKeys(code, shown.drawDate) : { older: null, newer: null };
  const marked = hit && /^\d{4}$/.test(hit) ? [hit] : [];
  const drawHref = (key: string): string => `/lottery/game/${code}?draw=${encodeURIComponent(key)}`;
  const link = (key: string | null): string | null => (key ? drawHref(key) : null);
  const olderHref = link(near.older);
  const newerHref = link(near.newer);
  const dateLabel = (d: { drawKey: string; drawDate: string }): string =>
    code === "th_glo" ? formatDrawDate(d.drawDate) : `${t("app.lottery.drawNo", { no: d.drawKey })} · ${formatDrawDate(d.drawDate)}`;
  const options = list.map((d) => ({ key: d.drawKey, label: dateLabel(d), href: drawHref(d.drawKey) }));
  if (shown && !list.some((d) => d.drawKey === shown.drawKey)) options.unshift({ key: shown.drawKey, label: dateLabel(shown), href: drawHref(shown.drawKey) });
  const perPage = COLUMNS * ROWS_PER_PAGE;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const page = parsePage(pageRaw, pages);
  const pageDraws = total > 0 ? await getRecentDraws(code, perPage, PAGE_TIERS[code], (page - 1) * perPage) : [];
  const keep = draw ? `&draw=${encodeURIComponent(draw)}` : "";
  const historyHref = (p: number): string => `/lottery/game/${code}?page=${p}${keep}#history`;
  const freq = code === "sg_toto" ? await getTotoFrequency() : null;
  const cells = freq ? frequencyCells(freq.counts, freq.draws) : null;
  const country = COUNTRY_OF[code];
  const main = shown?.tiers.find((x) => x.tier === "main")?.values ?? [];
  const add = shown?.tiers.find((x) => x.tier === "additional")?.values[0] ?? null;
  const tierValues = (tier: string): string[] => shown?.tiers.find((x) => x.tier === tier)?.values ?? [];

  const chanceNotice = (
    <section className="notice">
      <strong>{t("app.lottery.chanceTitle")}</strong>
      <div>{t(`app.lottery.chance.${code}`, { n: CHANCE_ONE_IN[code].toLocaleString("en-US") })}</div>
      <div className="muted">{t("app.lottery.chanceNote")}</div>
    </section>
  );

  return (
    <div className="stack">
      <p className="muted">
        <Link href="/lottery">{t("app.lottery.title")}</Link> / <Link href={`/lottery/${country}?game=${GAME_SLUG[code]}`}>{t(`app.lottery.countries.${country}`)}</Link> / {t(`app.lottery.shortGames.${code}`)}
      </p>
      <div className="titlerow">
        <h1>{t(`app.lottery.games.${code}`)}</h1>
        {total > 0 ? <span className="badge good">{t("app.lottery.drawsBadge", { count: total.toLocaleString("en-US") })}</span> : null}
      </div>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <nav className="tabs" aria-label="Sections">
        <Link href={`/lottery/game/${code}`} aria-current="page">{t("app.lottery.tabResults")}</Link>
        {cells ? <a href="#frequency">{t("app.lottery.tabFreq")}</a> : null}
        <Link href={`/lottery/picks?game=${GAME_SLUG[code]}`}>{t("app.lottery.tabPicks")}</Link>
      </nav>

      {!shown ? (
        <div className="empty">{t("app.lottery.noDraws")}</div>
      ) : (
        <>
          <DrawSelect
            action={`/lottery/game/${code}`}
            label={t("app.lottery.pickDraw")}
            options={options}
            value={shown.drawKey}
            older={olderHref ? { href: olderHref, label: t("app.lottery.olderDraw") } : null}
            newer={newerHref ? { href: newerHref, label: t("app.lottery.newerDraw") } : null}
            go={t("app.lottery.go")}
            find={{ placeholder: t("app.lottery.findPlaceholder"), searchAll: t("app.lottery.findAll"), value: find ?? "", error: findFailed ? t("app.lottery.findNone") : null }}
          />
          <div className="resultrow">
          <div className="stack">
          <div className={code === "sg_4d" ? "stack" : "splitwide"}>
            {code === "sg_4d" ? (
              <FourDResultBox
                title={t("app.lottery.games.sg_4d")}
                heading={`${t("app.lottery.drawNo", { no: shown.drawKey })} · ${formatDrawDate(shown.drawDate)}`}
                first={tierValues("first")[0] ?? ""}
                second={tierValues("second")[0] ?? ""}
                third={tierValues("third")[0] ?? ""}
                starter={tierValues("starter")}
                consolation={tierValues("consolation")}
                marked={marked}
                markKind={ord === "1" ? "order" : "exact"}
                labels={{
                  first: t("app.lottery.tier.first"),
                  second: t("app.lottery.tier.second"),
                  third: t("app.lottery.tier.third"),
                  starter: t("app.lottery.tier.starter"),
                  consolation: t("app.lottery.tier.consolation"),
                }}
              />
            ) : (
              <section className="panel stack">
                <div className="drawhead">
                  <strong>{code === "th_glo" ? shown.drawDate : t("app.lottery.drawNo", { no: shown.drawKey })}</strong>
                  {code === "th_glo" ? null : <span className="muted">{shown.drawDate}</span>}
                </div>
                {code === "sg_toto" ? (
                  <TotoResult main={main} additional={add} additionalLabel={t("app.lottery.tier.additional")} toggleLabel={t("app.lottery.showAdditional")} />
                ) : (
                  shown.tiers.map((tr) => (
                    <div className="tierrow" key={tr.tier}>
                      <span className="tierlabel muted">{t(`app.lottery.tier.${tr.tier}`)}</span>
                      <span className="ballrow">{tr.values.map((v, i) => <span key={`${v}-${i}`} className={tr.tier === "first" ? "ball" : "ball plain"}>{v}</span>)}</span>
                    </div>
                  ))
                )}
                {shown.groups.length > 0 ? (
                  <div className="tablewrap">
                    <table className="table">
                      <thead>
                        <tr><th>{t("app.lottery.colGroup")}</th><th className="num">{t("app.lottery.colPrize")}</th><th className="num">{t("app.lottery.colWinners")}</th></tr>
                      </thead>
                      <tbody>
                        {shown.groups.map((g) => (
                          <tr key={g.group}>
                            <td>{g.group}</td>
                            <td className="num">{formatAmount(g.amount) ?? t("app.lottery.noWinner")}</td>
                            <td className="num">{g.winners ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {code === "th_glo" ? <p className="muted">{t("app.lottery.lowerTiersNote")}</p> : null}
              </section>
            )}

            {cells && freq ? (
              <section className="panel stack" id="frequency">
                <h2>{t("app.lottery.freqTitle")}</h2>
                <FrequencyGrid cells={cells.cells} labels={{ above: t("app.lottery.freqAbove"), below: t("app.lottery.freqBelow"), near: t("app.lottery.freqNear") }} />
                <p className="muted">{t("app.lottery.freqNote", { draws: freq.draws, expected: cells.expected.toFixed(1), sd: cells.sd.toFixed(1) })}</p>
              </section>
            ) : null}
          </div>
          </div>
          <div className="stack">
            <aside className="panel sourcebox stack">
              <OfficialSource code={code} t={t} />
              {total > 0 ? <span className="badge good">{t("app.lottery.allChecked", { count: total })}</span> : null}
              {range ? <p className="muted rangenote">{t("app.lottery.dataRange", { from: formatDrawDate(range.from).replace(/^\w+, /, ""), to: formatDrawDate(range.to).replace(/^\w+, /, ""), years: yearsBetween(range.from, range.to) })}</p> : null}
            </aside>
            {chanceNotice}
          </div>
          </div>
          {code === "sg_4d" ? (
        <FourDSearch
          drawHref={`/lottery/game/${code}`}
          labels={{
            title: t("app.lottery.searchTitle"),
            help: t("app.lottery.searchHelp"),
            digit: t("app.lottery.searchDigit", { n: "{n}" }),
            button: t("app.lottery.searchButton"),
            incomplete: t("app.lottery.searchIncomplete"),
            failed: t("app.lottery.searchFailed"),
            found: t("app.lottery.searchFound", { number: "{number}", count: "{count}", draws: "{draws}", expected: "{expected}" }),
            foundOne: t("app.lottery.searchFoundOne", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
            none: t("app.lottery.searchNone", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
            showing: t("app.lottery.searchShowing", { shown: "{shown}", count: "{count}" }),
            colDraw: t("app.lottery.searchColDraw"),
            colDate: t("app.lottery.searchColDate"),
            colPrize: t("app.lottery.searchColPrize"),
            colNumber: t("app.lottery.searchColNumber"),
            orderTitle: t("app.lottery.orderTitle"),
            orderFound: t("app.lottery.orderFound", { orders: "{orders}", count: "{count}", draws: "{draws}", expected: "{expected}" }),
            orderZero: t("app.lottery.orderZero", { orders: "{orders}", draws: "{draws}", expected: "{expected}" }),
            orderNone: t("app.lottery.orderNone"),
            basis: t("app.lottery.searchBasis", { prizes: "{prizes}", draws: "{draws}", expected: "{expected}" }),
            orderBasis: t("app.lottery.orderBasis", { prizes: "{prizes}", orders: "{orders}", expected: "{expected}" }),
            loser: t("app.lottery.orderLoser"),
            winner: t("app.lottery.orderWinner"),
            add: t("app.lottery.listAdd"),
            clear: t("app.lottery.listClear"),
            listTitle: t("app.lottery.listTitle"),
            listEmpty: t("app.lottery.listEmpty"),
            remove: t("app.lottery.listRemove", { number: "{number}" }),
            note: t("app.lottery.searchNote"),
            tiers: {
              first: t("app.lottery.tier.first"),
              second: t("app.lottery.tier.second"),
              third: t("app.lottery.tier.third"),
              starter: t("app.lottery.tier.starter"),
              consolation: t("app.lottery.tier.consolation"),
            },
          }}
        />
          ) : null}
        </>
      )}

      {!shown ? chanceNotice : null}

      {pageDraws.length > 0 ? (
        <section className="panel stack" id="history">
          <h2>{t("app.lottery.history")}</h2>
          <div className="drawgrid c3">
            {pageDraws.map((d) => <DrawBlock key={d.drawKey} draw={d} t={t} />)}
          </div>
          <Pager
            page={page}
            pages={pages}
            href={historyHref}
            labels={{ prev: t("app.lottery.pagePrev"), next: t("app.lottery.pageNext"), count: t("app.lottery.pageOf", { page, pages }), nav: t("app.lottery.pagination") }}
          />
        </section>
      ) : null}
    </div>
  );
}
