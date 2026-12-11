import type { ComponentConfig, Config, CustomField, Slot } from "@puckeditor/core";
import type { ReactElement, ReactNode } from "react";
import { SHOW_TO, visibleTo, type ShowTo, type Viewer } from "@/lib/site/showTo";
import { PbTabs } from "@/components/builder/PbTabs";
import { renderMarkup } from "@/lib/builder/markup";
import { safeHref } from "@/lib/builder/pageData";
import { videoEmbed } from "@/lib/builder/video";
import { FREQUENCY_GAMES, LOTTERY_GAMES, MARKET_GROUPS, MARKET_ROWS, type DataWidget } from "@/lib/builder/dataWidgets";
import type { GameCode } from "@/lib/lottery/normalize";

/**
 * The site builder's widgets, shared by the editor (Settings > Website > Pages) and the public pages, which render the
 * same saved data on the server. Widgets style themselves with theme tokens only (classes pb-* in globals.css):
 * no widget has a free color, size or HTML field.
 *
 * Labels come from `L(key, English)`: the editor page passes admin texts (tr), the public page needs none.
 */
export type Label = (key: string, english: string) => string;

type Space = "s" | "m" | "l";
type Align = "left" | "center";
export type SectionProps = { background: "none" | "panel" | "raised"; padding: Space; content: Slot };
export type ColumnsProps = { count: "2" | "3" | "4"; gap: Space; stack: boolean; col1: Slot; col2: Slot; col3: Slot; col4: Slot };
export type HeadingProps = { text: string; level: "h1" | "h2" | "h3"; align: Align; muted: boolean };
export type TextProps = { text: string; size: "normal" | "small"; align: Align; muted: boolean };
export type ImageProps = { src: string; alt: string; width: "full" | "half"; caption: string };
export type ButtonProps = { label: string; href: string; style: "primary" | "default"; align: Align };
export type RootProps = { title: string; description: string; indexable: boolean; ogImage?: string; category?: string };
type Count = "2" | "3" | "4";
type Tone = "info" | "good" | "warn" | "bad";
type QA = { title: string; text: string };
export type DividerProps = { space: Space };
export type SpacerProps = { size: Space | "xl" };
export type TabsProps = { items: QA[] };
export type AccordionProps = { items: QA[]; openFirst: boolean };
export type IconListProps = { icon: "check" | "arrow" | "dot"; items: { text: string; href: string }[] };
export type CalloutProps = { tone: Tone; title: string; text: string };
export type TableProps = { rows: string; header: boolean };
export type CardGridProps = { count: Count; items: { title: string; text: string; href: string; linkLabel: string }[] };
export type GalleryProps = { count: Count; items: { src: string; alt: string; caption: string }[] };
export type VideoProps = { url: string; title: string };
export type CounterProps = { value: string; prefix: string; suffix: string; label: string; sourceLabel: string; sourceHref: string };
export type ProgressBarProps = { label: string; value: number };
export type TestimonialProps = { quote: string; name: string; role: string };
export type LinksProps = { style: "primary" | "default"; items: { label: string; href: string }[] };
export type MarketTableProps = { title: string; group: (typeof MARKET_GROUPS)[number]; rows: number };
export type LotteryLatestProps = { game: GameCode; showLinks: boolean };
export type NumberFrequencyProps = { game: GameCode };
export type SavedSectionProps = { section: string };
/** A saved section the editor can offer (Settings > Website > Sections). */
export type SectionChoice = { slug: string; title: string };

export type Widgets = {
  Section: SectionProps;
  Columns: ColumnsProps;
  Heading: HeadingProps;
  Text: TextProps;
  Image: ImageProps;
  Button: ButtonProps;
  Divider: DividerProps;
  Spacer: SpacerProps;
  Tabs: TabsProps;
  Accordion: AccordionProps;
  IconList: IconListProps;
  Callout: CalloutProps;
  Table: TableProps;
  CardGrid: CardGridProps;
  Gallery: GalleryProps;
  Video: VideoProps;
  Counter: CounterProps;
  ProgressBar: ProgressBarProps;
  Testimonial: TestimonialProps;
  Links: LinksProps;
  MarketTable: MarketTableProps;
  LotteryLatest: LotteryLatestProps;
  NumberFrequency: NumberFrequencyProps;
  SavedSection: SavedSectionProps;
};
export type BuilderConfig = Config<Widgets, RootProps>;

const cx = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(" ");

/** Yes or no setting as a Toggle-Slide (project rule: never a check mark). */
function toggleField(label: string): CustomField<boolean> {
  return {
    type: "custom",
    label,
    render: ({ id, value, onChange, readOnly }) => (
      <div className="pb-fieldrow">
        <span id={`${id}-label`}>{label}</span>
        <button type="button" role="switch" className="toggle" aria-checked={value === true} aria-labelledby={`${id}-label`} disabled={readOnly} onClick={() => onChange(!value)} />
      </div>
    ),
  };
}

const spaceOptions = (L: Label) => [
  { label: L("space.s", "Small"), value: "s" },
  { label: L("space.m", "Medium"), value: "m" },
  { label: L("space.l", "Large"), value: "l" },
];
const countOptions = [
  { label: "2", value: "2" },
  { label: "3", value: "3" },
  { label: "4", value: "4" },
];
const ICONS = {
  check: <path d="M4 12.5l5 5L20 6.5" />,
  arrow: <path d="M5 12h13M13 6l6 6-6 6" />,
  dot: <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />,
};
const TONE_MARK: Record<Tone, string> = { info: "i", good: "✓", warn: "!", bad: "×" };

/** Table widget text: one row per line, cells split by "|". */
export const tableRows = (rows: string): string[][] =>
  rows
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "")
    .map((l) => l.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));

const alignOptions = (L: Label) => [
  { label: L("align.left", "Left"), value: "left" },
  { label: L("align.center", "Center"), value: "center" },
];

/**
 * `kind` adds the fields only some pages have: a blog post has a category. `sections` are the saved sections the
 * Saved section widget offers; a saved section itself cannot hold one, so it is left out of that editor's list.
 */
export function makeConfig(L: Label, kind: string = "page", sections: SectionChoice[] = []): BuilderConfig {
  const config = withShowTo(baseConfig(L, sections), L);
  if (kind === "section" && config.categories?.layout) {
    config.categories.layout.components = (config.categories.layout.components ?? []).filter((c) => c !== "SavedSection");
    // Widgets in no category would show under "Other"; hide that list, so the section editor cannot offer it.
    config.categories.other = { visible: false };
  }
  if (kind === "post" && config.root) {
    config.root.fields = { ...config.root.fields, category: { type: "text", label: L("root.category", "Blog category (optional, one short name)") } } as typeof config.root.fields;
  }
  return config;
}

function baseConfig(L: Label, sections: SectionChoice[]): BuilderConfig {
  // Texts used while rendering are read here, once, so the editor page can collect every label on the server.
  const noImage = L("d.noImage", "Add an image address in the settings on the right.");
  const noVideo = L("d.noVideo", "Add a YouTube or Vimeo link in the settings on the right.");
  const sourceWord = L("d.source", "Source");
  const liveNote = L("d.liveNote", "Live data. The numbers show on the published page and in Preview.");
  const groupNames: Record<(typeof MARKET_GROUPS)[number], string> = {
    all: L("grp.all", "All markets"),
    Energy: L("grp.energy", "Energy"),
    Grains: L("grp.grains", "Grains"),
    Inventory: L("grp.inventory", "Inventory"),
    Positioning: L("grp.positioning", "Positioning"),
  };
  const gameNames: Record<GameCode, string> = {
    sg_toto: L("game.sg_toto", "Singapore TOTO"),
    sg_4d: L("game.sg_4d", "Singapore 4D"),
    th_glo: L("game.th_glo", "Thai Government Lottery"),
    my_magnum_4d: L("game.my_magnum_4d", "Magnum 4D"),
    my_magnum_mgold: L("game.my_magnum_mgold", "Magnum mGold"),
    my_magnum_jackpot_gold: L("game.my_magnum_jackpot_gold", "Magnum 4D Jackpot Gold"),
    my_magnum_life: L("game.my_magnum_life", "Magnum Life"),
    my_magnum_powerball: L("game.my_magnum_powerball", "Magnum Powerball"),
  };
  const widgetNames: Record<DataWidget, string> = {
    MarketTable: L("w.marketTable", "Market table"),
    LotteryLatest: L("w.lotteryLatest", "Latest lottery result"),
    NumberFrequency: L("w.numberFrequency", "Number frequency"),
  };
  const sectionName = L("w.savedSection", "Saved section");
  const sectionNone = L("d.noSections", "No saved sections yet. Make one in Settings > Website > Sections.");
  const sectionPick = L("d.pickSection", "Choose a saved section in the settings on the right.");
  const sectionNote = L("d.sectionNote", "Shows the published section. Edit it in Settings > Website > Sections; every page that uses it changes.");
  /** Public pages draw the live box on the server; the editor (no live renderer) shows what will go there. */
  const live = (kind: DataWidget, props: Record<string, unknown>, what: string): ReactElement => {
    const meta = ((props.puck as { metadata?: RenderMeta } | undefined)?.metadata ?? {}) as RenderMeta;
    if (meta.live) return <>{meta.live(kind, props)}</>;
    return (
      <div className="pb-live">
        <strong>{widgetNames[kind]}</strong>
        <span>{what}</span>
        <span className="muted pb-small">{liveNote}</span>
      </div>
    );
  };
  return {
    categories: {
      layout: { title: L("cat.layout", "Layout"), components: ["Section", "Columns", "Divider", "Spacer", "Tabs", "Accordion", "SavedSection"] },
      basic: { title: L("cat.basic", "Basic"), components: ["Heading", "Text", "Image", "Button", "IconList", "Callout", "Table", "CardGrid", "Gallery", "Video", "Counter", "ProgressBar", "Testimonial", "Links"] },
      data: { title: L("cat.data", "Market and lottery data"), components: ["MarketTable", "LotteryLatest", "NumberFrequency"] },
    },
    root: {
      fields: {
        title: { type: "text", label: L("root.title", "Search title") },
        description: { type: "textarea", label: L("root.description", "Search description") },
        indexable: toggleField(L("root.indexable", "Show in search engines")),
        ogImage: { type: "text", label: L("root.ogImage", "Share image for link previews (/media/… or https://)") },
      },
      defaultProps: { title: "", description: "", indexable: true, ogImage: "", category: "" },
      render: ({ children }) => <div className="pb-page">{children}</div>,
    },
    components: {
      Section: {
        label: L("w.section", "Section"),
        fields: {
          background: {
            type: "select",
            label: L("f.background", "Background"),
            options: [
              { label: L("bg.none", "None"), value: "none" },
              { label: L("bg.panel", "Panel"), value: "panel" },
              { label: L("bg.raised", "Raised panel"), value: "raised" },
            ],
          },
          padding: { type: "select", label: L("f.padding", "Inner space"), options: spaceOptions(L) },
          content: { type: "slot" },
        },
        defaultProps: { background: "panel", padding: "m", content: [] },
        render: ({ background, padding, content: Content }) => (
          <section className={cx("pb-section", background !== "none" && `pb-bg-${background}`, `pb-pad-${padding}`)}>
            <Content className="pb-stack" />
          </section>
        ),
      },
      Columns: {
        label: L("w.columns", "Columns"),
        fields: {
          count: {
            type: "select",
            label: L("f.count", "Columns"),
            options: [
              { label: "2", value: "2" },
              { label: "3", value: "3" },
              { label: "4", value: "4" },
            ],
          },
          gap: { type: "select", label: L("f.gap", "Space between"), options: spaceOptions(L) },
          stack: toggleField(L("f.stack", "Stack on phones")),
          col1: { type: "slot" },
          col2: { type: "slot" },
          col3: { type: "slot" },
          col4: { type: "slot" },
        },
        defaultProps: { count: "2", gap: "m", stack: true, col1: [], col2: [], col3: [], col4: [] },
        render: ({ count, gap, stack, col1: C1, col2: C2, col3: C3, col4: C4 }) => {
          const n = Number(count);
          return (
            <div className={cx("pb-cols", `pb-cols-${count}`, `pb-gap-${gap}`, stack && "pb-stackphone")}>
              <C1 className="pb-stack" />
              <C2 className="pb-stack" />
              {n >= 3 ? <C3 className="pb-stack" /> : null}
              {n >= 4 ? <C4 className="pb-stack" /> : null}
            </div>
          );
        },
      },
      Heading: {
        label: L("w.heading", "Heading"),
        fields: {
          text: { type: "text", label: L("f.text", "Text") },
          level: {
            type: "select",
            label: L("f.level", "Level"),
            options: [
              { label: "H1", value: "h1" },
              { label: "H2", value: "h2" },
              { label: "H3", value: "h3" },
            ],
          },
          align: { type: "select", label: L("f.align", "Alignment"), options: alignOptions(L) },
          muted: toggleField(L("f.muted", "Muted color")),
        },
        defaultProps: { text: L("d.heading", "Heading"), level: "h2", align: "left", muted: false },
        render: ({ text, level, align, muted }) => {
          const Tag = level;
          return <Tag className={cx(align === "center" && "pb-center", muted && "muted")}>{text}</Tag>;
        },
      },
      Text: {
        label: L("w.text", "Text"),
        fields: {
          text: { type: "textarea", label: L("f.textFormat", "Text (**bold**, *italic*, [link](/path), lines starting with - make a list)") },
          size: {
            type: "select",
            label: L("f.size", "Size"),
            options: [
              { label: L("size.normal", "Normal"), value: "normal" },
              { label: L("size.small", "Small"), value: "small" },
            ],
          },
          align: { type: "select", label: L("f.align", "Alignment"), options: alignOptions(L) },
          muted: toggleField(L("f.muted", "Muted color")),
        },
        defaultProps: { text: L("d.text", "Write your text here. A blank line starts a new paragraph."), size: "normal", align: "left", muted: false },
        render: ({ text, size, align, muted }) => (
          <div className={cx("pb-text", size === "small" && "pb-small", align === "center" && "pb-center", muted && "muted")}>
            {renderMarkup(text)}
          </div>
        ),
      },
      Image: {
        label: L("w.image", "Image"),
        fields: {
          src: { type: "text", label: L("f.src", "Image address (/media/… from Settings > Website > Media, or https://)") },
          alt: { type: "text", label: L("f.alt", "Description for screen readers (required)") },
          width: {
            type: "select",
            label: L("f.width", "Width"),
            options: [
              { label: L("width.full", "Full width"), value: "full" },
              { label: L("width.half", "Half width"), value: "half" },
            ],
          },
          caption: { type: "text", label: L("f.caption", "Caption (optional)") },
        },
        defaultProps: { src: "", alt: "", width: "full", caption: "" },
        render: ({ src, alt, width, caption }) => {
          const url = safeHref(src);
          if (!url) return <div className="pb-empty">{noImage}</div>;
          return (
            <figure className={cx("pb-figure", width === "half" && "pb-half")}>
              {/* Builder images come from any https address, so Next's image optimizer (fixed hosts) is not used. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pb-img" src={url} alt={alt} loading="lazy" decoding="async" />
              {caption ? <figcaption className="muted">{caption}</figcaption> : null}
            </figure>
          );
        },
      },
      Button: {
        label: L("w.button", "Button"),
        fields: {
          label: { type: "text", label: L("f.label", "Text on the button") },
          href: { type: "text", label: L("f.href", "Link (/path or https://)") },
          style: {
            type: "select",
            label: L("f.style", "Style"),
            options: [
              { label: L("style.primary", "Primary"), value: "primary" },
              { label: L("style.default", "Default"), value: "default" },
            ],
          },
          align: { type: "select", label: L("f.align", "Alignment"), options: alignOptions(L) },
        },
        defaultProps: { label: L("d.button", "Open the Data Library"), href: "/library", style: "primary", align: "left" },
        render: ({ label, href, style, align }) => {
          const url = safeHref(href);
          const external = url !== null && url.startsWith("https://");
          return (
            <div className={cx("pb-btnrow", align === "center" && "pb-center")}>
              {url ? (
                <a className={cx("btn", style === "primary" && "primary")} href={url} {...(external ? { rel: "noopener noreferrer" } : {})}>
                  {label}
                </a>
              ) : (
                <span className={cx("btn", style === "primary" && "primary")} aria-disabled="true">
                  {label}
                </span>
              )}
            </div>
          );
        },
      },
      Divider: {
        label: L("w.divider", "Divider"),
        fields: { space: { type: "select", label: L("f.spaceAround", "Space around"), options: spaceOptions(L) } },
        defaultProps: { space: "m" },
        render: ({ space }) => <hr className={`pb-divider pb-my-${space}`} />,
      },
      Spacer: {
        label: L("w.spacer", "Spacer"),
        fields: {
          size: {
            type: "select",
            label: L("f.height", "Height"),
            options: [...spaceOptions(L), { label: L("space.xl", "Extra large"), value: "xl" }],
          },
        },
        defaultProps: { size: "m" },
        render: ({ size }) => <div className={`pb-spacer pb-spacer-${size}`} aria-hidden="true" />,
      },
      Tabs: {
        label: L("w.tabs", "Tabs"),
        fields: {
          items: {
            type: "array",
            label: L("f.tabs", "Tabs"),
            arrayFields: { title: { type: "text", label: L("f.title", "Title") }, text: { type: "textarea", label: L("f.textFormat", "Text (**bold**, *italic*, [link](/path), lines starting with - make a list)") } },
            defaultItemProps: { title: L("d.tab", "Tab"), text: "" },
            getItemSummary: (item) => item.title || L("d.tab", "Tab"),
          },
        },
        defaultProps: { items: [{ title: L("d.tab1", "First tab"), text: L("d.tabText", "Text of this tab.") }, { title: L("d.tab2", "Second tab"), text: L("d.tabText", "Text of this tab.") }] },
        render: ({ items }) => <PbTabs items={items.map((it) => ({ title: it.title, body: renderMarkup(it.text) }))} />,
      },
      Accordion: {
        label: L("w.accordion", "Accordion"),
        fields: {
          items: {
            type: "array",
            label: L("f.questions", "Items"),
            arrayFields: { title: { type: "text", label: L("f.title", "Title") }, text: { type: "textarea", label: L("f.textFormat", "Text (**bold**, *italic*, [link](/path), lines starting with - make a list)") } },
            defaultItemProps: { title: L("d.question", "Question"), text: "" },
            getItemSummary: (item) => item.title || L("d.question", "Question"),
          },
          openFirst: toggleField(L("f.openFirst", "First item open")),
        },
        defaultProps: { items: [{ title: L("d.question", "Question"), text: L("d.answer", "Answer.") }], openFirst: false },
        render: ({ items, openFirst }) => (
          <div className="pb-accordion">
            {items.map((it, i) => (
              <details key={i} className="pb-acc" open={openFirst && i === 0}>
                <summary>{it.title}</summary>
                <div className="pb-text">{renderMarkup(it.text)}</div>
              </details>
            ))}
          </div>
        ),
      },
      IconList: {
        label: L("w.iconList", "Icon list"),
        fields: {
          icon: {
            type: "select",
            label: L("f.icon", "Icon"),
            options: [
              { label: L("icon.check", "Check"), value: "check" },
              { label: L("icon.arrow", "Arrow"), value: "arrow" },
              { label: L("icon.dot", "Dot"), value: "dot" },
            ],
          },
          items: {
            type: "array",
            label: L("f.items", "Items"),
            arrayFields: { text: { type: "text", label: L("f.text", "Text") }, href: { type: "text", label: L("f.hrefOptional", "Link (optional)") } },
            defaultItemProps: { text: L("d.item", "Item"), href: "" },
            getItemSummary: (item) => item.text || L("d.item", "Item"),
          },
        },
        defaultProps: { icon: "check", items: [{ text: L("d.item", "Item"), href: "" }] },
        render: ({ icon, items }) => (
          <ul className="pb-iconlist">
            {items.map((it, i) => {
              const url = safeHref(it.href);
              return (
                <li key={i}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{ICONS[icon]}</svg>
                  {url ? <a href={url}>{it.text}</a> : <span>{it.text}</span>}
                </li>
              );
            })}
          </ul>
        ),
      },
      Callout: {
        label: L("w.callout", "Callout"),
        fields: {
          tone: {
            type: "select",
            label: L("f.tone", "Kind"),
            options: [
              { label: L("tone.info", "Information"), value: "info" },
              { label: L("tone.good", "Good news"), value: "good" },
              { label: L("tone.warn", "Caution"), value: "warn" },
              { label: L("tone.bad", "Important"), value: "bad" },
            ],
          },
          title: { type: "text", label: L("f.title", "Title") },
          text: { type: "textarea", label: L("f.textFormat", "Text (**bold**, *italic*, [link](/path), lines starting with - make a list)") },
        },
        defaultProps: { tone: "info", title: L("d.calloutTitle", "Good to know"), text: "" },
        render: ({ tone, title, text }) => (
          <div className={`notice ${tone} pb-callout`}>
            <span className="pb-tonemark" aria-hidden="true">{TONE_MARK[tone]}</span>
            <div className="pb-stack">
              {title ? <strong>{title}</strong> : null}
              <div className="pb-text">{renderMarkup(text)}</div>
            </div>
          </div>
        ),
      },
      Table: {
        label: L("w.table", "Table"),
        fields: {
          rows: { type: "textarea", label: L("f.rows", "Rows: one per line, cells split by |") },
          header: toggleField(L("f.header", "First row is the header")),
        },
        defaultProps: { rows: "Name | Value\nExample | 1", header: true },
        render: ({ rows, header }) => {
          const all = tableRows(rows);
          const head = header ? all[0] : undefined;
          const body = header ? all.slice(1) : all;
          return (
            <div className="tablewrap">
              <table className="table">
                {head ? <thead><tr>{head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead> : null}
                <tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        },
      },
      CardGrid: {
        label: L("w.cardGrid", "Card grid"),
        fields: {
          count: { type: "select", label: L("f.count", "Columns"), options: countOptions },
          items: {
            type: "array",
            label: L("f.cards", "Cards"),
            arrayFields: {
              title: { type: "text", label: L("f.title", "Title") },
              text: { type: "textarea", label: L("f.text", "Text") },
              href: { type: "text", label: L("f.hrefOptional", "Link (optional)") },
              linkLabel: { type: "text", label: L("f.linkLabel", "Link text") },
            },
            defaultItemProps: { title: L("d.card", "Card"), text: "", href: "", linkLabel: "" },
            getItemSummary: (item) => item.title || L("d.card", "Card"),
          },
        },
        defaultProps: { count: "3", items: [{ title: L("d.card", "Card"), text: "", href: "", linkLabel: "" }] },
        render: ({ count, items }) => (
          <div className={`pb-cols pb-cols-${count} pb-gap-m pb-stackphone`}>
            {items.map((it, i) => {
              const url = safeHref(it.href);
              return (
                <div key={i} className="panel pb-stack">
                  <h3>{it.title}</h3>
                  {it.text ? <p className="muted">{it.text}</p> : null}
                  {url ? <a href={url} className="pb-cardlink">{it.linkLabel || it.title}</a> : null}
                </div>
              );
            })}
          </div>
        ),
      },
      Gallery: {
        label: L("w.gallery", "Gallery"),
        fields: {
          count: { type: "select", label: L("f.count", "Columns"), options: countOptions },
          items: {
            type: "array",
            label: L("f.images", "Images"),
            arrayFields: {
              src: { type: "text", label: L("f.src", "Image address (/media/… from Settings > Website > Media, or https://)") },
              alt: { type: "text", label: L("f.alt", "Description for screen readers (required)") },
              caption: { type: "text", label: L("f.caption", "Caption (optional)") },
            },
            defaultItemProps: { src: "", alt: "", caption: "" },
            getItemSummary: (item) => item.alt || item.src || L("d.image", "Image"),
          },
        },
        defaultProps: { count: "3", items: [] },
        render: ({ count, items }) => (
          <div className={`pb-cols pb-cols-${count} pb-gap-s pb-stackphone`}>
            {items.map((it, i) => {
              const url = safeHref(it.src);
              return url ? (
                <figure key={i} className="pb-figure">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="pb-img" src={url} alt={it.alt} loading="lazy" decoding="async" />
                  {it.caption ? <figcaption className="muted">{it.caption}</figcaption> : null}
                </figure>
              ) : (
                <div key={i} className="pb-empty">{noImage}</div>
              );
            })}
          </div>
        ),
      },
      Video: {
        label: L("w.video", "Video"),
        fields: {
          url: { type: "text", label: L("f.videoUrl", "YouTube or Vimeo link") },
          title: { type: "text", label: L("f.videoTitle", "Title for screen readers") },
        },
        defaultProps: { url: "", title: "" },
        render: ({ url, title }) => {
          const v = videoEmbed(url);
          if (!v) return <div className="pb-empty">{noVideo}</div>;
          return (
            <div className="pb-video">
              <iframe src={v.src} title={title || "Video"} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            </div>
          );
        },
      },
      Counter: {
        label: L("w.counter", "Counter"),
        fields: {
          value: { type: "text", label: L("f.value", "Number") },
          prefix: { type: "text", label: L("f.prefix", "Before the number (optional)") },
          suffix: { type: "text", label: L("f.suffix", "After the number (optional)") },
          label: { type: "text", label: L("f.counterLabel", "What it counts") },
          sourceLabel: { type: "text", label: L("f.sourceLabel", "Source name (shown under it)") },
          sourceHref: { type: "text", label: L("f.sourceHref", "Source link (/library or https://)") },
        },
        defaultProps: { value: "13", prefix: "", suffix: "", label: L("d.counterLabel", "official data series"), sourceLabel: "", sourceHref: "/library" },
        render: ({ value, prefix, suffix, label, sourceLabel, sourceHref }) => {
          const src = safeHref(sourceHref);
          return (
            <div className="pb-counter">
              <span className="pb-counter-num num">{prefix}{value}{suffix}</span>
              <span className="muted">{label}</span>
              {src ? <a className="pb-small" href={src}>{sourceLabel || sourceWord}</a> : null}
            </div>
          );
        },
      },
      ProgressBar: {
        label: L("w.progress", "Progress bar"),
        fields: {
          label: { type: "text", label: L("f.progressLabel", "Label") },
          value: { type: "number", label: L("f.percent", "Percent (0 to 100)"), min: 0, max: 100 },
        },
        defaultProps: { label: L("d.progress", "Progress"), value: 50 },
        render: ({ label, value }) => {
          const v = Math.max(0, Math.min(100, Number(value) || 0));
          return (
            <div className="pb-progress">
              <div className="pb-progress-head"><span>{label}</span><span className="num">{v}%</span></div>
              <div className="pb-progress-bar" role="progressbar" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${v}%` }} />
              </div>
            </div>
          );
        },
      },
      Testimonial: {
        label: L("w.testimonial", "Quote"),
        fields: {
          quote: { type: "textarea", label: L("f.quote", "Quote (real words of a real person)") },
          name: { type: "text", label: L("f.name", "Name") },
          role: { type: "text", label: L("f.role", "Role or company (optional)") },
        },
        defaultProps: { quote: "", name: "", role: "" },
        render: ({ quote, name, role }) => (
          <figure className="pb-quote panel">
            <blockquote>{quote}</blockquote>
            {name ? <figcaption><strong>{name}</strong>{role ? <span className="muted"> · {role}</span> : null}</figcaption> : null}
          </figure>
        ),
      },
      Links: {
        label: L("w.links", "Links"),
        fields: {
          style: {
            type: "select",
            label: L("f.style", "Style"),
            options: [
              { label: L("style.default", "Default"), value: "default" },
              { label: L("style.primary", "Primary"), value: "primary" },
            ],
          },
          items: {
            type: "array",
            label: L("f.links", "Links"),
            arrayFields: { label: { type: "text", label: L("f.linkLabel", "Link text") }, href: { type: "text", label: L("f.href", "Link (/path or https://)") } },
            defaultItemProps: { label: L("d.link", "Link"), href: "/" },
            getItemSummary: (item) => item.label || L("d.link", "Link"),
          },
        },
        defaultProps: { style: "default", items: [{ label: L("d.link", "Link"), href: "/" }] },
        render: ({ style, items }) => (
          <div className="pb-links">
            {items.map((it, i) => {
              const url = safeHref(it.href);
              return url ? (
                <a key={i} className={cx("btn", style === "primary" && "primary")} href={url} {...(url.startsWith("https://") ? { rel: "noopener noreferrer" } : {})}>{it.label}</a>
              ) : null;
            })}
          </div>
        ),
      },
      MarketTable: {
        label: widgetNames.MarketTable,
        fields: {
          title: { type: "text", label: L("f.titleOptional", "Title (optional)") },
          group: { type: "select", label: L("f.marketGroup", "Markets"), options: MARKET_GROUPS.map((g) => ({ label: groupNames[g], value: g })) },
          rows: { type: "number", label: L("f.rows", "Most rows"), min: MARKET_ROWS.min, max: MARKET_ROWS.max },
        },
        defaultProps: { title: "", group: "all", rows: 10 },
        render: (props) => live("MarketTable", props as unknown as Record<string, unknown>, `${groupNames[props.group] ?? props.group} · ${props.rows}`),
      },
      LotteryLatest: {
        label: widgetNames.LotteryLatest,
        fields: {
          game: { type: "select", label: L("f.game", "Game"), options: LOTTERY_GAMES.map((g) => ({ label: gameNames[g], value: g })) },
          showLinks: toggleField(L("f.showLinks", "Show links to the game pages")),
        },
        defaultProps: { game: "sg_toto", showLinks: true },
        render: (props) => live("LotteryLatest", props as unknown as Record<string, unknown>, gameNames[props.game] ?? props.game),
      },
      SavedSection: {
        label: sectionName,
        fields: {
          section: {
            type: "select",
            label: sectionName,
            options: [{ label: sections.length === 0 ? sectionNone : "-", value: "" }, ...sections.map((x) => ({ label: x.title, value: x.slug }))],
          },
        },
        defaultProps: { section: "" },
        render: (props) => {
          const meta = ((props as { puck?: { metadata?: RenderMeta } }).puck?.metadata ?? {}) as RenderMeta;
          if (meta.live) return <>{meta.live("SavedSection", props as unknown as Record<string, unknown>)}</>;
          const chosen = sections.find((x) => x.slug === props.section);
          return (
            <div className="pb-live">
              <strong>{sectionName}</strong>
              <span>{chosen ? chosen.title : props.section || sectionPick}</span>
              <span className="muted pb-small">{sectionNote}</span>
            </div>
          );
        },
      },
      NumberFrequency: {
        label: widgetNames.NumberFrequency,
        fields: {
          game: { type: "select", label: L("f.game", "Game"), options: FREQUENCY_GAMES.map((g) => ({ label: gameNames[g], value: g })) },
        },
        defaultProps: { game: "sg_toto" },
        render: (props) => live("NumberFrequency", props as unknown as Record<string, unknown>, gameNames[props.game] ?? props.game),
      },
    },
  };
}

/** English labels, for the public pages (they show no labels) and tests. */
export const englishConfig = (): BuilderConfig => makeConfig((_key, english) => english);

/** What the editor and the public pages pass to Puck: who is looking, and whether this is the editor. */
/** `lang` is the language of the page being drawn, so a saved section inside it uses the same language. */
export type RenderMeta = { viewer?: Viewer; editing?: boolean; live?: LiveRenderer; nested?: boolean; lang?: string };
/** Draws a data widget's live box or a saved section (server only, passed by the public page and the preview). */
export type LiveRenderer = (kind: DataWidget | "SavedSection", props: Record<string, unknown>) => ReactNode;

/**
 * Every widget gets a "Show to" setting. On a public page the server leaves a hidden widget out entirely
 * (no HTML, nothing to reveal with CSS); a page rendered without a viewer counts as a visitor.
 * In the editor everything stays visible, with a badge on widgets that are not for everyone.
 */
function withShowTo(config: BuilderConfig, L: Label): BuilderConfig {
  const names: Record<ShowTo, string> = {
    all: L("show.all", "Everyone"),
    visitors: L("show.visitors", "Visitors only (not signed in)"),
    members: L("show.members", "Signed-in only"),
    team: L("show.team", "Team only"),
  };
  const field = { type: "select" as const, label: L("f.showTo", "Show to"), options: SHOW_TO.map((v) => ({ label: names[v], value: v })) };
  // Every widget is changed the same way, so the per-widget prop types do not matter here.
  const components = config.components as unknown as Record<string, ComponentConfig<Record<string, unknown>>>;
  for (const comp of Object.values(components)) {
    const render = comp.render;
    comp.fields = { ...comp.fields, showTo: field };
    comp.defaultProps = { ...comp.defaultProps, showTo: "all" };
    comp.render = (props) => {
      const meta = (props.puck?.metadata ?? {}) as RenderMeta;
      const rule = props.showTo as ShowTo | undefined;
      if (meta.editing) {
        const inner: ReactNode = render(props);
        return rule && rule !== "all" ? (
          <div className="pb-showto">
            <span className="badge info">{names[rule] ?? rule}</span>
            {inner}
          </div>
        ) : (
          <>{inner}</>
        );
      }
      return visibleTo(rule, meta.viewer ?? "visitor") ? render(props) : <></>;
    };
  }
  return config;
}
