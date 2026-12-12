import Link from "next/link";
import { notFound } from "next/navigation";
import { DrawBlock } from "@/components/DrawBlock";
import { Pager } from "@/components/DrawHistoryControls";
import { DrawSelect } from "@/components/DrawSelect";
import { FourDResultBox } from "@/components/FourDResultBox";
import { FourDSearch } from "@/components/FourDSearch";
import { GameResultBox } from "@/components/GameResultBox";
import { GoldSearch } from "@/components/GoldSearch";
import { NumberSearch } from "@/components/NumberSearch";
import { HistoryFilter } from "@/components/HistoryFilter";
import { FrequencyGrid } from "@/components/FrequencyGrid";
import { LotteryOff, LotteryPreview } from "@/components/LotteryNotices";
import { OfficialSource } from "@/components/OfficialSource";
import { CHANCE_ONE_IN, COUNTRY_OF, GAME_SLUG, fourDGroup, gameFromParam, hasGames, hasPicks, isEndedGame, isFourD, isGoldGame, numberGame } from "@/lib/lottery/countries";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { getArchiveCount, getDrawByKey, getDrawCount, getDrawKeyByDate, getDrawList, getDrawRange, getNeighbourKeys, getRecentDraws, getNumberFrequency } from "@/lib/lottery/read";
import { PAGE_TIERS, defaultSearchPeriod, formatAmount, formatDrawDate, frequencyCells, monthEnd, monthsBefore, parseFind, parsePage, yearsBetween } from "@/lib/lottery/view";
import { getSettingValues } from "@/lib/settings";
import { MembersGate } from "@/components/SignInToUse";
import { lockedForViewer } from "@/lib/auth/membersOnly";
import { FavoriteStar } from "@/components/FavoriteStar";
import { starState } from "@/lib/dashboard/stars";
import { starKey } from "@/lib/dashboard/starKey";
import { starLabels } from "@/lib/dashboard/starLabels";
import { getLocale, getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ game: string }>; searchParams: Promise<{ draw?: string; find?: string; page?: string; hit?: string; ord?: string; year?: string; month?: string }> };

const HISTORY = 15;
const COLUMNS = 3;
const ROWS_PER_PAGE = 1;

export default async function GamePage({ params, searchParams }: Props) {
  const [{ game }, { draw, find, page: pageRaw, hit, ord, year: yearRaw, month: monthRaw }] = await Promise.all([params, searchParams]);
  const code = gameFromParam(game);
  if (!code) notFound();
  const [access, t, locale] = await Promise.all([lotteryAccess(), getT(), getLocale()]);
  if (access === "off") return <LotteryOff t={t} />;
  const gameSwitch = await gameAccess(code);
  if (gameSwitch === "off") notFound();

  const [draws, total, range, settingValues, archiveCount, searchLocked, stars] = await Promise.all([getRecentDraws(code, HISTORY, PAGE_TIERS[code]), getDrawCount(code), getDrawRange(code), getSettingValues(), getArchiveCount(code), lockedForViewer("members.search"), starState()]);
  const listMonths = Number(settingValues["lottery.drawListMonths"]);
  const list = await getDrawList(code, listMonths > 0 && range ? monthsBefore(range.to, listMonths) : undefined);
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
  const firstYear = Number((range?.from ?? "").slice(0, 4));
  const lastYear = Number((range?.to ?? "").slice(0, 4));
  const yearPick = yearRaw !== undefined && /^\d{4}$/.test(yearRaw) && Number(yearRaw) >= firstYear && Number(yearRaw) <= lastYear ? yearRaw : "";
  const monthPick = yearPick !== "" && monthRaw !== undefined && /^(0?[1-9]|1[0-2])$/.test(monthRaw) ? monthRaw.padStart(2, "0") : "";
  const allPick = yearRaw === "all";
  const recentFrom = !allPick && yearPick === "" && listMonths > 0 && range ? monthsBefore(range.to, listMonths) : null;
  const historyPeriod =
    yearPick !== ""
      ? monthPick === ""
        ? { from: `${yearPick}-01-01`, to: `${yearPick}-12-31` }
        : { from: `${yearPick}-${monthPick}-01`, to: monthEnd(`${yearPick}-${monthPick}`) }
      : recentFrom !== null && range
        ? { from: recentFrom, to: range.to }
        : undefined;
  const historyTotal = historyPeriod ? await getDrawCount(code, historyPeriod) : total;
  const pages = Math.max(1, Math.ceil(historyTotal / perPage));
  const page = parsePage(pageRaw, pages);
  const pageDraws = historyTotal > 0 ? await getRecentDraws(code, perPage, PAGE_TIERS[code], (page - 1) * perPage, historyPeriod) : [];
  const keep = `${draw ? `&draw=${encodeURIComponent(draw)}` : ""}${yearPick ? `&year=${yearPick}` : allPick ? "&year=all" : ""}${monthPick ? `&month=${monthPick}` : ""}`;
  const historyHref = (p: number): string => `/lottery/game/${code}?page=${p}${keep}#history`;
  const numberRule = numberGame(code);
  const freq = numberRule ? await getNumberFrequency(code) : null;
  const cells = freq && numberRule ? frequencyCells(freq.counts, freq.draws, numberRule) : null;
  const country = COUNTRY_OF[code];
  const main = shown?.tiers.find((x) => x.tier === "main")?.values ?? [];
  const add = shown?.tiers.find((x) => x.tier === "additional")?.values[0] ?? null;
  const tierValues = (tier: string): string[] => shown?.tiers.find((x) => x.tier === tier)?.values ?? [];

  const monthName = new Intl.DateTimeFormat(locale === "th" ? "th-TH-u-ca-gregory" : "en-GB", { month: "short", timeZone: "UTC" });
  const newest = (range?.to ?? shown?.drawDate ?? "").slice(0, 10);
  const searchSpan = {
    minYear: Number((range?.from ?? newest).slice(0, 4)),
    maxYear: Number(newest.slice(0, 4)),
    ...defaultSearchPeriod(newest),
    months: Array.from({ length: 12 }, (_, m) => monthName.format(new Date(Date.UTC(2024, m, 1)))),
  };

  const chanceOne = CHANCE_ONE_IN[code];
  const chanceNotice =
    chanceOne === undefined ? null : (
      <section className="notice">
        <strong>{t("app.lottery.chanceTitle")}</strong>
        <div>{t(`app.lottery.chance.${code}`, { n: chanceOne.toLocaleString("en-US") })}</div>
        <div className="muted">{t("app.lottery.chanceNote")}</div>
      </section>
    );

  /** Malaysian amounts are in ringgit. Singapore and Thai amounts keep the plain number they always had. */
  const money = (amount: string | null): string | null => {
    const text = formatAmount(amount);
    return text !== null && country === "my" ? `RM ${text}` : text;
  };
  // Prize rows of the draw on show (Magnum 4D jackpots, or the gold prizes of the two gold games).
  const rowOf = (group: string) => shown?.groups.find((g) => g.group === group);
  // Stored prize names come in three shapes: "3" or "Group 3" (TOTO, localised with app.lottery.prizeGroup) and keys such as "jackpot1" (Magnum, app.lottery.prizeName.*).
  const prizeLabel = (name: string): string => {
    const num = /^(?:Group\s+)?(\d+)$/.exec(name);
    return num ? (/^\d+$/.test(name) ? name : t("app.lottery.prizeGroup", { n: num[1]! })) : t(`app.lottery.prizeName.${name}`);
  };
  const groupsTable =
    shown && shown.groups.length > 0 ? (
      <div className="tablewrap">
        <table className="table">
          <thead>
            <tr><th>{t(country === "my" ? "app.lottery.colPrizeName" : "app.lottery.colGroup")}</th><th className="num">{t("app.lottery.colPrize")}</th><th className="num">{t("app.lottery.colWinners")}</th></tr>
          </thead>
          <tbody>
            {shown.groups.map((g) => (
              <tr key={g.group}>
                <td>{prizeLabel(g.group)}</td>
                <td className="num">{money(g.amount) ?? t("app.lottery.noWinner")}</td>
                <td className="num">{g.winners === null || g.winners === undefined ? "-" : g.winners.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : null;

  // mgold and 4D Jackpot Gold are their own games, read from the Magnum 4D draws that include them. The numbers are worked out in buildDrawView.
  const mgoldNo = isGoldGame(code) ? (tierValues("mgold")[0] ?? null) : null;
  const goldenNo = isGoldGame(code) ? (tierValues("golden")[0] ?? null) : null;
  const noWinner = t("app.lottery.noWinner");
  const goldContent =
    mgoldNo !== null && shown ? (
      <>
        <GameResultBox
          title={t(`app.lottery.games.${code}`)}
          heading={`${t("app.lottery.drawNo", { no: shown.drawKey })} · ${formatDrawDate(shown.drawDate)}`}
          top={[{ label: t("app.lottery.mgoldNumber"), values: [mgoldNo] }]}
          groups={goldenNo !== null ? [{ label: t("app.lottery.goldenNumber"), values: [goldenNo], circle: true }] : []}
        >
          {code === "my_magnum_mgold" ? (
            <p className="muted prizenote">{t("app.lottery.tier.first")}: {money(rowOf("mgold")?.amount ?? null) ?? noWinner}</p>
          ) : (
            <>
              <p className="muted prizenote">{t("app.lottery.prizeName.goldJackpot1")}: {money(rowOf("goldJackpot1")?.amount ?? null) ?? noWinner}</p>
              <p className="muted prizenote">{t("app.lottery.prizeName.goldJackpot2")}: {money(rowOf("goldJackpot2")?.amount ?? null) ?? noWinner}</p>
            </>
          )}
        </GameResultBox>
        {groupsTable}
        <p className="muted prizenote">{t("app.lottery.derivedNote")}</p>
      </>
    ) : null;

  return (
    <div className="stack">
      <p className="muted navline">
        <Link href="/lottery">{t("app.lottery.title")}</Link> / <Link href={`/lottery/${country}?game=${GAME_SLUG[code]}`}>{t(`app.lottery.countries.${country}`)}</Link> / {t(`app.lottery.shortGames.${code}`)}
      </p>
      <div className="titlerow">
        <h1>{t(`app.lottery.games.${code}`)}</h1>
        {stars.show ? <FavoriteStar kind="lottery" refCode={code} initial={stars.on.has(starKey("lottery", code))} signedIn={stars.signedIn} next={`/lottery/game/${code}`} name={t(`app.lottery.games.${code}`)} labels={starLabels(t)} /> : null}
        {total > 0 ? <span className="badge good">{t("app.lottery.drawsBadge", { count: total.toLocaleString("en-US") })}</span> : null}
        {archiveCount > 0 ? <span className="badge warn">{t("app.lottery.drawsSplit", { official: (total - archiveCount).toLocaleString("en-US"), archive: archiveCount.toLocaleString("en-US") })}</span> : null}
      </div>
      {access === "preview" ? <LotteryPreview t={t} /> : null}
      {gameSwitch === "preview" ? <div className="notice" role="status">{t("app.lottery.hiddenNotice")}</div> : null}
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <nav className="tabs" aria-label="Sections">
        <Link href={`/lottery/game/${code}`} aria-current="page">{t("app.lottery.tabResults")}</Link>
        {cells ? <a href="#frequency">{t("app.lottery.tabFreq")}</a> : null}
        {hasPicks(code) ? <Link href={`/lottery/picks?game=${GAME_SLUG[code]}`}>{t("app.lottery.tabPicks")}</Link> : null}
        {hasGames(code) ? <Link href={`/lottery/game/${code}/play`}>{t("app.lottery.tabGames")}</Link> : null}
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
          <div className={numberRule ? "splitwide" : "stack"}>
            {isGoldGame(code) ? goldContent : isFourD(code) ? (
              <>
              <FourDResultBox
                title={t(`app.lottery.games.${code}`)}
                heading={`${t("app.lottery.drawNo", { no: shown.drawKey })} · ${formatDrawDate(shown.drawDate)}`}
                first={tierValues("first")[0] ?? ""}
                second={tierValues("second")[0] ?? ""}
                third={tierValues("third")[0] ?? ""}
                starter={tierValues(fourDGroup(code))}
                consolation={tierValues("consolation")}
                marked={marked}
                markKind={ord === "1" ? "order" : "exact"}
                labels={{
                  first: t("app.lottery.tier.first"),
                  second: t("app.lottery.tier.second"),
                  third: t("app.lottery.tier.third"),
                  starter: t(`app.lottery.tier.${fourDGroup(code)}`),
                  consolation: t("app.lottery.tier.consolation"),
                }}
              />
              {groupsTable}
              </>
            ) : (
              <GameResultBox
                title={t(`app.lottery.games.${code}`)}
                heading={code === "th_glo" ? formatDrawDate(shown.drawDate) : `${t("app.lottery.drawNo", { no: shown.drawKey })} · ${formatDrawDate(shown.drawDate)}`}
                tiles={numberRule !== undefined}
                columns={numberRule?.pick}
                extra={code === "sg_toto" && add ? { value: add, label: t("app.lottery.tier.additional") } : undefined}
                top={
                  numberRule
                    ? Array.from({ length: numberRule.pick }, (_, i) => ({ label: `#${i + 1}`, values: main[i] ? [main[i]!] : [] }))
                    : code === "my_magnum_powerball"
                      ? [{ label: t("app.lottery.tier.ball"), values: tierValues("ball") }]
                      : [
                        { label: t("app.lottery.tier.first"), values: tierValues("first") },
                        { label: t("app.lottery.tier.last3f"), values: tierValues("last3f") },
                        { label: t("app.lottery.tier.last3b"), values: tierValues("last3b") },
                      ]
                }
                groups={
                  code === "sg_toto"
                    ? []
                    : code === "my_magnum_life"
                      ? [{ label: t("app.lottery.tier.bonus"), values: tierValues("bonus"), circle: true }]
                      : code === "my_magnum_powerball"
                        ? []
                        : [
                        { label: t("app.lottery.tier.last2"), values: tierValues("last2") },
                        { label: t("app.lottery.tier.near1"), values: tierValues("near1") },
                        { label: t("app.lottery.tier.second"), values: tierValues("second") },
                        { label: t("app.lottery.tier.third"), values: tierValues("third") },
                      ]
                }
              >
                {groupsTable}
                {code === "th_glo" ? <p className="muted prizenote">{t("app.lottery.lowerTiersNote")}</p> : null}
                {shown.archive ? <p className="muted prizenote"><span className="badge warn">{t("app.lottery.archiveBadge")}</span> {t("app.lottery.archiveDrawNote")}</p> : null}
              </GameResultBox>
            )}

            {cells && freq ? (
              <section className="panel stack" id="frequency">
                <h2>{t("app.lottery.freqTitle")}</h2>
                <p className="muted freqhint">{t(numberRule?.bonus === 1 ? "app.lottery.freqHint" : "app.lottery.freqHintNoExtra")}</p>
                <FrequencyGrid cells={cells.cells} labels={{ above: t("app.lottery.freqAbove"), below: t("app.lottery.freqBelow"), near: t("app.lottery.freqNear") }} />
                <p className="muted">{t("app.lottery.freqNote", { draws: freq.draws, expected: cells.expected.toFixed(1), sd: cells.sd.toFixed(1) })}</p>
              </section>
            ) : null}
          </div>
          </div>
          <div className="stack">
            <aside className="panel sourcebox stack">
              <OfficialSource code={code} t={t} archive={archiveCount} />
              {total > 0 ? <span className="badge good">{t("app.lottery.allChecked", { count: total - archiveCount })}</span> : null}
              {range ? <p className="muted rangenote">{t("app.lottery.dataRange", { from: formatDrawDate(range.from).replace(/^\w+, /, ""), to: formatDrawDate(range.to).replace(/^\w+, /, ""), years: yearsBetween(range.from, range.to) })}</p> : null}
              {isEndedGame(code) && range ? <p className="muted rangenote">{t("app.lottery.endedNote", { date: formatDrawDate(range.to).replace(/^\w+, /, "") })}</p> : null}
            </aside>
            {chanceNotice}
          </div>
          </div>
          {isGoldGame(code) ? (
            <MembersGate locked={searchLocked} t={t} next={`/lottery/game/${code}`}>
            <GoldSearch
              game={code}
              drawHref={`/lottery/game/${code}`}
              span={searchSpan}
              labels={{
                title: t(code === "my_magnum_mgold" ? "app.lottery.goldSearch.titleMgold" : "app.lottery.goldSearch.titleJackpotGold"),
                help: t(code === "my_magnum_mgold" ? "app.lottery.goldSearch.helpMgold" : "app.lottery.goldSearch.helpJackpotGold"),
                digit: t("app.lottery.goldSearch.digit", { n: "{n}" }),
                goldenDigit: t("app.lottery.goldSearch.goldenDigit", { n: "{n}" }),
                button: t("app.lottery.searchButton"),
                add: t("app.lottery.listAdd"),
                clear: t("app.lottery.listClear"),
                incomplete: t(code === "my_magnum_mgold" ? "app.lottery.goldSearch.incomplete" : "app.lottery.goldSearch.incompleteGolden"),
                failed: t("app.lottery.searchFailed"),
                found: t("app.lottery.goldSearch.found", { number: "{number}", count: "{count}", draws: "{draws}", expected: "{expected}" }),
                foundOne: t("app.lottery.goldSearch.foundOne", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
                none: t("app.lottery.goldSearch.none", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
                basis: t("app.lottery.goldSearch.basis", { draws: "{draws}", pct: "{pct}", expected: "{expected}" }),
                legend: t("app.lottery.goldSearch.legend"),
                note: t("app.lottery.searchNote"),
                period: t("app.lottery.searchPeriod"),
                periodTo: t("app.lottery.searchPeriodTo"),
                fromMonth: t("app.lottery.searchFromMonth"),
                fromYear: t("app.lottery.searchFromYear"),
                toMonth: t("app.lottery.searchToMonth"),
                toYear: t("app.lottery.searchToYear"),
                periodBad: t("app.lottery.searchPeriodBad"),
                infoTitle: t("app.lottery.searchInfoTitle"),
                infoClose: t("app.lottery.searchInfoClose"),
                colDraw: t("app.lottery.searchColDraw"),
                colDate: t("app.lottery.searchColDate"),
                colPrize: t("app.lottery.searchColPrize"),
                colNumber: t("app.lottery.searchColNumber"),
                range: t("app.lottery.searchRange", { from: "{from}", to: "{to}", count: "{count}" }),
                perPage: t("app.lottery.searchPerPage"),
                prev: t("app.lottery.pagePrev"),
                next: t("app.lottery.pageNext"),
                pageOf: t("app.lottery.pageOf", { page: "{page}", pages: "{pages}" }),
                pagination: t("app.lottery.searchPagination"),
                listTitle: t("app.lottery.listTitle"),
                listEmpty: t(code === "my_magnum_mgold" ? "app.lottery.goldSearch.listEmptyMgold" : "app.lottery.goldSearch.listEmptyJackpotGold"),
                remove: t("app.lottery.listRemove", { number: "{number}" }),
                duplicate: t("app.lottery.listDuplicate", { number: "{number}" }),
                levels: Object.fromEntries(["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "jackpot1", "jackpot2"].map((k) => [k, t(`app.lottery.goldSearch.level.${k}`)])),
              }}
            />
            </MembersGate>
          ) : null}
          {isFourD(code) ? (
        <MembersGate locked={searchLocked} t={t} next={`/lottery/game/${code}`}>
        <FourDSearch
          game={code}
          drawHref={`/lottery/game/${code}`}
          span={searchSpan}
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
            range: t("app.lottery.searchRange", { from: "{from}", to: "{to}", count: "{count}" }),
            perPage: t("app.lottery.searchPerPage"),
            prev: t("app.lottery.pagePrev"),
            next: t("app.lottery.pageNext"),
            pageOf: t("app.lottery.pageOf", { page: "{page}", pages: "{pages}" }),
            pagination: t("app.lottery.searchPagination"),
            period: t("app.lottery.searchPeriod"),
            periodTo: t("app.lottery.searchPeriodTo"),
            fromMonth: t("app.lottery.searchFromMonth"),
            fromYear: t("app.lottery.searchFromYear"),
            toMonth: t("app.lottery.searchToMonth"),
            toYear: t("app.lottery.searchToYear"),
            periodBad: t("app.lottery.searchPeriodBad"),
            infoTitle: t("app.lottery.searchInfoTitle"),
            infoClose: t("app.lottery.searchInfoClose"),
            colDraw: t("app.lottery.searchColDraw"),
            colDate: t("app.lottery.searchColDate"),
            colPrize: t("app.lottery.searchColPrize"),
            colNumber: t("app.lottery.searchColNumber"),
            orderTitle: t("app.lottery.orderTitle"),
            orderFound: t("app.lottery.orderFound", { orders: "{orders}", count: "{count}", draws: "{draws}", expected: "{expected}" }),
            orderZero: t("app.lottery.orderZero", { orders: "{orders}", draws: "{draws}", expected: "{expected}" }),
            orderNone: t("app.lottery.orderNone"),
            odds: t("app.lottery.searchOdds", { pct: "{pct}", every: "{every}" }),
            basis: t("app.lottery.searchBasis", { prizes: "{prizes}", draws: "{draws}", expected: "{expected}" }),
            orderBasis: t("app.lottery.orderBasis", { prizes: "{prizes}", orders: "{orders}", expected: "{expected}" }),
            loser: t("app.lottery.orderLoser"),
            winner: t("app.lottery.orderWinner"),
            add: t("app.lottery.listAdd"),
            clear: t("app.lottery.listClear"),
            listTitle: t("app.lottery.listTitle"),
            listEmpty: t("app.lottery.listEmpty"),
            remove: t("app.lottery.listRemove", { number: "{number}" }),
            duplicate: t("app.lottery.listDuplicate", { number: "{number}" }),
            note: t("app.lottery.searchNote"),
            tiers: {
              first: t("app.lottery.tier.first"),
              second: t("app.lottery.tier.second"),
              third: t("app.lottery.tier.third"),
              starter: t("app.lottery.tier.starter"),
              special: t("app.lottery.tier.special"),
              consolation: t("app.lottery.tier.consolation"),
            },
          }}
        />
        </MembersGate>
          ) : null}
          {code === "sg_toto" || code === "my_magnum_life" || code === "th_glo" ? (
            <MembersGate locked={searchLocked} t={t} next={`/lottery/game/${code}`}>
            <NumberSearch
              game={code}
              rule={numberRule}
              drawHref={`/lottery/game/${code}`}
              toto={numberRule ? {
                span: searchSpan,
                add: t("app.lottery.listAdd"),
                listTitle: t("app.lottery.listTitle"),
                listEmpty: t(numberRule?.bonus === 1 ? "app.lottery.listEmptyToto" : "app.lottery.listEmptyNoExtra"),
                remove: t("app.lottery.listRemove", { number: "{number}" }),
                duplicate: t("app.lottery.listDuplicate", { number: "{number}" }),
                period: t("app.lottery.searchPeriod"),
                periodTo: t("app.lottery.searchPeriodTo"),
                fromMonth: t("app.lottery.searchFromMonth"),
                fromYear: t("app.lottery.searchFromYear"),
                toMonth: t("app.lottery.searchToMonth"),
                toYear: t("app.lottery.searchToYear"),
                periodBad: t("app.lottery.searchPeriodBad"),
                infoTitle: t("app.lottery.searchInfoTitle"),
                infoClose: t("app.lottery.searchInfoClose"),
                partialTitle: t("app.lottery.partialTitle"),
                partialChip: t("app.lottery.partialChip", { matched: "{matched}", total: "{total}" }),
                groupName: t("app.lottery.prizeGroup", { n: "{n}" }),
                groupTitle: t("app.lottery.prizeGroupTitle"),
                extraLabel: t("app.lottery.searchExtra"),
              } : undefined}
              labels={{
                archive: t("app.lottery.archiveBadge"),
                title: t(`app.lottery.numSearch.${code}.title`),
                help: t(`app.lottery.numSearch.${code}.help`),
                box: t("app.lottery.searchDigit", { n: "{n}" }),
                button: t("app.lottery.searchButton"),
                clear: t("app.lottery.listClear"),
                incomplete: t(`app.lottery.numSearch.${code}.incomplete`),
                failed: t("app.lottery.searchFailed"),
                found: t("app.lottery.searchFound", { number: "{number}", count: "{count}", draws: "{draws}", expected: "{expected}" }),
                foundOne: t("app.lottery.searchFoundOne", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
                none: t("app.lottery.searchNone", { number: "{number}", draws: "{draws}", expected: "{expected}" }),
                basis: t(`app.lottery.numSearch.${code}.basis`, { draws: "{draws}", perDraw: "{perDraw}", expected: "{expected}" }),
                note: t("app.lottery.searchNote"),
                emptyNote: t("app.lottery.searchEmptyNote"),
                colDraw: t("app.lottery.searchColDraw"),
                colDate: t("app.lottery.searchColDate"),
                colNumber: t("app.lottery.searchColNumber"),
                colPrize: t("app.lottery.searchColPrize"),
                range: t("app.lottery.searchRange", { from: "{from}", to: "{to}", count: "{count}" }),
                perPage: t("app.lottery.searchPerPage"),
                prev: t("app.lottery.pagePrev"),
                next: t("app.lottery.pageNext"),
                pageOf: t("app.lottery.pageOf", { page: "{page}", pages: "{pages}" }),
                pagination: t("app.lottery.searchPagination"),
                tiers: Object.fromEntries(["main", "first", "second", "third", "fourth", "fifth", "last2", "last3f", "last3b", "near1"].map((k) => [k, t(`app.lottery.tier.${k}`)])),
              }}
            />
            </MembersGate>
          ) : null}
        </>
      )}

      {!shown ? chanceNotice : null}

      {total > 0 ? (
        <section className="panel stack" id="history">
          <div className="sectionhead">
            <h2>{t("app.lottery.history")}</h2>
            <HistoryFilter
              key={`${allPick ? "all" : yearPick}-${monthPick}`}
              action={`/lottery/game/${code}`}
              draw={draw ?? ""}
              year={allPick ? "all" : yearPick}
              month={monthPick}
              recentMonths={listMonths > 0 ? listMonths : 0}
              maxYear={searchSpan.maxYear}
              minYear={searchSpan.minYear}
              months={searchSpan.months}
              labels={{ year: t("app.lottery.filterYear"), month: t("app.lottery.filterMonth"), allYears: t("app.lottery.allYears"), allMonths: t("app.lottery.allMonths"), go: t("app.lottery.go"), recent: t("app.lottery.filterRecent", { months: listMonths }) }}
            />
          </div>
          {pageDraws.length === 0 ? <p className="muted">{t("app.lottery.historyEmpty")}</p> : (
            <div className={numberRule ? "drawgrid c3 totogrid" : "drawgrid c3"}>
              {pageDraws.map((d) => <DrawBlock key={d.drawKey} draw={d} t={t} />)}
            </div>
          )}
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
