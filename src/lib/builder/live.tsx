import Link from "next/link";
import { DrawBlock } from "@/components/DrawBlock";
import { FrequencyGrid } from "@/components/FrequencyGrid";
import { MarketTable } from "@/components/MarketTable";
import { OfficialSource } from "@/components/OfficialSource";
import { FREQUENCY_GAMES, LOTTERY_GAMES, MARKET_GROUPS, marketRows } from "@/lib/builder/dataWidgets";
import { Render } from "@puckeditor/core/rsc";
import { checkPageData } from "@/lib/builder/pageData";
import { publishedBySlug } from "@/lib/builder/store";
import { englishConfig, type LiveRenderer, type RenderMeta } from "@/lib/builder/widgets";
import { gameAccess, lotteryAccess } from "@/lib/lottery/access";
import { COUNTRY_OF, GAME_SLUG, numberGame } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";
import { getArchiveCount, getNumberFrequency, getRecentDraws } from "@/lib/lottery/read";
import { frequencyCells } from "@/lib/lottery/view";
import { getMarketRows } from "@/lib/marketData";
import { getSettingValues } from "@/lib/settings";
import { getLocale, getT } from "@/lib/t";
import { isLocale } from "@/lib/locale";

/**
 * Server side of the data widgets (Phase B5): the same components and reads as the market and lottery pages,
 * so a builder page shows exactly what those pages show. Lottery boxes follow the lottery and game switches:
 * a game that is off shows nothing to visitors (the team sees it, as on the game pages in preview).
 */
const pick = <T extends string>(allowed: readonly T[], v: unknown, fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

async function LiveMarketTable({ title, group, rows }: { title: string; group: (typeof MARKET_GROUPS)[number]; rows: number }) {
  const [all, s, t] = await Promise.all([getMarketRows(), getSettingValues(), getT()]);
  const shown = (group === "all" ? all : all.filter((r) => r.group === group)).slice(0, rows);
  return (
    <section className="panel stack pb-data">
      {title ? <h2>{title}</h2> : null}
      {shown.length > 0 ? <MarketTable rows={shown} sparklines={s["site.sparklines"] === "1"} t={t} /> : <div className="empty">{t("app.markets.empty")}</div>}
    </section>
  );
}

async function gameShown(code: GameCode): Promise<boolean> {
  return (await lotteryAccess()) !== "off" && (await gameAccess(code)) !== "off";
}

async function LiveLotteryLatest({ game, showLinks }: { game: GameCode; showLinks: boolean }) {
  if (!(await gameShown(game))) return null;
  const [draws, archive, t] = await Promise.all([getRecentDraws(game, 1), getArchiveCount(game), getT()]);
  const latest = draws[0];
  return (
    <section className="panel stack pb-data">
      <div>
        <div className="muted">{t(`app.lottery.countries.${COUNTRY_OF[game]}`)}</div>
        <h2>{t(`app.lottery.games.${game}`)}</h2>
      </div>
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      {latest ? <DrawBlock draw={latest} t={t} /> : <div className="empty">{t("app.lottery.noDraws")}</div>}
      <OfficialSource code={game} t={t} compact archive={archive} />
      {showLinks ? (
        <div className="row">
          <Link className="btn primary" href={`/lottery/${COUNTRY_OF[game]}?game=${GAME_SLUG[game]}`}>{t("app.lottery.openDashboard")}</Link>
          <Link className="btn" href={`/lottery/game/${game}`}>{t("app.lottery.gamePage")}</Link>
        </div>
      ) : null}
    </section>
  );
}

async function LiveNumberFrequency({ game }: { game: GameCode }) {
  const rule = numberGame(game);
  if (!rule || !(await gameShown(game))) return null;
  const [freq, t] = await Promise.all([getNumberFrequency(game), getT()]);
  if (!freq) return null;
  const cells = frequencyCells(freq.counts, freq.draws, rule);
  return (
    <section className="panel stack pb-data">
      <h2>{t("app.lottery.freqTitle")} · {t(`app.lottery.games.${game}`)}</h2>
      <p className="disclaimer">{t("app.lottery.fun")}</p>
      <FrequencyGrid cells={cells.cells} labels={{ above: t("app.lottery.freqAbove"), below: t("app.lottery.freqBelow"), near: t("app.lottery.freqNear") }} />
      <p className="muted">{t("app.lottery.freqNote", { draws: freq.draws, expected: cells.expected.toFixed(1), sd: cells.sd.toFixed(1) })}</p>
      <OfficialSource code={game} t={t} compact />
    </section>
  );
}

/**
 * A saved section (Phase B6): its published version in the visitor's language (English fallback), drawn with the
 * same widgets and the same "Show to" rules. A section inside a section is never drawn (the editor also refuses it).
 */
async function LiveSavedSection({ slug, meta }: { slug: string; meta: RenderMeta }) {
  if (meta.nested || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  const lang = meta.lang !== undefined && isLocale(meta.lang) ? meta.lang : await getLocale();
  const found = await publishedBySlug(slug, lang, "section").catch(() => null);
  if (!found) return null;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(found.json);
  } catch {
    return null;
  }
  const checked = checkPageData(parsed);
  if (!checked.ok) return null;
  return <Render config={englishConfig()} data={checked.data as never} metadata={{ viewer: meta.viewer, live: liveWidget, nested: true, lang: found.lang }} />;
}

/** Passed to Puck as metadata.live on public pages and the preview. Saved values are checked again here. */
export const liveWidget: LiveRenderer = (kind, props) => {
  if (kind === "SavedSection") {
    const meta = ((props.puck as { metadata?: RenderMeta } | undefined)?.metadata ?? {}) as RenderMeta;
    return <LiveSavedSection slug={typeof props.section === "string" ? props.section : ""} meta={meta} />;
  }
  if (kind === "MarketTable") {
    return <LiveMarketTable title={typeof props.title === "string" ? props.title : ""} group={pick(MARKET_GROUPS, props.group, "all")} rows={marketRows(props.rows)} />;
  }
  if (kind === "LotteryLatest") return <LiveLotteryLatest game={pick(LOTTERY_GAMES, props.game, "sg_toto")} showLinks={props.showLinks !== false} />;
  return <LiveNumberFrequency game={pick(FREQUENCY_GAMES, props.game, "sg_toto")} />;
};
