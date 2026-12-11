import { videoEmbed } from "@/lib/builder/video";
import { isShowTo } from "@/lib/site/showTo";
import { DATA_CHOICES, DATA_WIDGETS } from "@/lib/builder/dataWidgets";

/**
 * Saved builder pages: what a page may contain, the checks before publishing, and the page status.
 * Pure, so it can be tested and used on the server and in the editor alike.
 */

export const WIDGET_TYPES = [
  "Section", "Columns", "Divider", "Spacer", "Tabs", "Accordion",
  "Heading", "Text", "Image", "Button", "IconList", "Callout", "Table", "CardGrid", "Gallery", "Video", "Counter", "ProgressBar", "Testimonial", "Links",
  ...DATA_WIDGETS,
  "SavedSection",
] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

/** Props that hold other widgets (Puck slots). */
export const SLOT_PROPS: Record<WidgetType, readonly string[]> = {
  Section: ["content"],
  Columns: ["col1", "col2", "col3", "col4"],
  Divider: [], Spacer: [], Tabs: [], Accordion: [], Heading: [], Text: [], Image: [], Button: [], IconList: [], Callout: [],
  Table: [], CardGrid: [], Gallery: [], Video: [], Counter: [], ProgressBar: [], Testimonial: [], Links: [],
  MarketTable: [], LotteryLatest: [], NumberFrequency: [], SavedSection: [],
};

/** Props that hold a list of plain items (Puck array fields): each item is an object of texts, numbers and yes/no values. */
export const ARRAY_PROPS: Partial<Record<WidgetType, readonly string[]>> = {
  IconList: ["items"], Tabs: ["items"], Accordion: ["items"], CardGrid: ["items"], Gallery: ["items"], Links: ["items"],
};
const ARRAY_MAX = 50;
/** Item keys that hold an address: checked like every widget link. */
const URL_KEYS = ["href", "src"];

/** Hard limits that keep a page light on shared hosting. */
/** A Saved section widget names its section by address (the same form as page addresses). */
const SECTION_REF = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Longest blog category name. */
export const CATEGORY_MAX = 40;
/** Longest blog excerpt kept for the list and the feed (from the search description). */
export const EXCERPT_MAX = 300;

export const LIMITS = { depth: 6, items: 400, text: 5000, rootText: 500, json: 300_000, arrayItems: ARRAY_MAX } as const;

export type Item = { type: WidgetType; props: Record<string, unknown> };
export type PageData = { root: { props: Record<string, unknown> }; content: Item[] };

export const emptyPage = (): PageData => ({ root: { props: { title: "", description: "", indexable: true, ogImage: "", category: "" } }, content: [] });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isWidget = (v: unknown): v is WidgetType => typeof v === "string" && (WIDGET_TYPES as readonly string[]).includes(v);

/**
 * A link or image address a widget may use: a path on this site ("/library", "#top") or an https address.
 * Anything else is refused: javascript:, data:, "//host", plain http, user:password@ and control characters.
 */
export function safeHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (v === "" || v.length > 2000 || /[\x00-\x1f\s\\]/.test(v)) return null;
  if (v.startsWith("#")) return v;
  if (v.startsWith("/")) return v.startsWith("//") ? null : v;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.username === "" && u.password === "" ? v : null;
  } catch {
    return null;
  }
}

export type DataError = { code: "format" | "unknownWidget" | "tooDeep" | "tooMany" | "tooLong" | "badValue" | "badImage" | "badLink" | "badVideo" | "tooBig"; widget?: string };
export type Checked = { ok: true; data: PageData; json: string } | { ok: false; error: DataError };

function walk(items: unknown, depth: number, count: { n: number }, out: Item[]): DataError | null {
  if (!Array.isArray(items)) return { code: "format" };
  if (depth > LIMITS.depth) return { code: "tooDeep" };
  for (const it of items) {
    if (++count.n > LIMITS.items) return { code: "tooMany" };
    if (!isObj(it) || !isWidget(it.type)) return { code: "unknownWidget", widget: isObj(it) ? String(it.type) : undefined };
    const type = it.type;
    if (!isObj(it.props) || typeof it.props.id !== "string" || it.props.id === "") return { code: "format", widget: type };
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(it.props)) {
      if (SLOT_PROPS[type].includes(k)) {
        const children: Item[] = [];
        const e = walk(v ?? [], depth + 1, count, children);
        if (e) return e;
        props[k] = children;
      } else if (ARRAY_PROPS[type]?.includes(k)) {
        if (!Array.isArray(v) || v.length > ARRAY_MAX) return { code: "badValue", widget: type };
        const list: Record<string, unknown>[] = [];
        for (const entry of v) {
          if (!isObj(entry)) return { code: "badValue", widget: type };
          const item: Record<string, unknown> = {};
          for (const [ik, iv] of Object.entries(entry)) {
            if (typeof iv === "string") {
              if (iv.length > LIMITS.text) return { code: "tooLong", widget: type };
              if (URL_KEYS.includes(ik) && iv.trim() !== "" && safeHref(iv) === null) return { code: ik === "src" ? "badImage" : "badLink", widget: type };
              item[ik] = iv;
            } else if (typeof iv === "boolean" || (typeof iv === "number" && Number.isFinite(iv))) item[ik] = iv;
            else if (iv !== null && iv !== undefined) return { code: "badValue", widget: type };
          }
          list.push(item);
        }
        props[k] = list;
      } else if (typeof v === "string") {
        if (v.length > LIMITS.text) return { code: "tooLong", widget: type };
        props[k] = v;
      } else if (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) {
        props[k] = v;
      } else if (v !== null && v !== undefined) {
        return { code: "badValue", widget: type };
      }
    }
    if (type === "Image" && typeof props.src === "string" && props.src.trim() !== "" && safeHref(props.src) === null) return { code: "badImage", widget: type };
    for (const key of ["href", "sourceHref"]) {
      const v = props[key];
      if (typeof v === "string" && v.trim() !== "" && safeHref(v) === null) return { code: "badLink", widget: type };
    }
    if (props.showTo !== undefined && !isShowTo(props.showTo)) return { code: "badValue", widget: type };
    const choices = (DATA_CHOICES as Partial<Record<WidgetType, Record<string, readonly string[]>>>)[type];
    for (const [key, allowed] of Object.entries(choices ?? {})) if (!allowed.includes(String(props[key]))) return { code: "badValue", widget: type };
    if (type === "SavedSection" && !(props.section === undefined || props.section === "" || (typeof props.section === "string" && SECTION_REF.test(props.section)))) return { code: "badValue", widget: type };
    if (type === "Video" && typeof props.url === "string" && props.url.trim() !== "" && videoEmbed(props.url) === null) return { code: "badVideo", widget: type };
    out.push({ type, props });
  }
  return null;
}

/** Checks a page sent by the editor and keeps only what a page may hold (root fields and known widgets). */
export function checkPageData(input: unknown): Checked {
  if (!isObj(input)) return { ok: false, error: { code: "format" } };
  const rootIn = isObj(input.root) && isObj(input.root.props) ? input.root.props : {};
  const root: Record<string, unknown> = {};
  for (const key of ["title", "description"] as const) {
    const v = rootIn[key];
    if (v === undefined || v === null) root[key] = "";
    else if (typeof v === "string" && v.length <= LIMITS.rootText) root[key] = v;
    else return { ok: false, error: { code: typeof v === "string" ? "tooLong" : "badValue" } };
  }
  root.indexable = rootIn.indexable !== false;
  // Share image (Phase B7): the picture link previews show (og:image). A path on this site or https only.
  const ogImage = rootIn.ogImage;
  if (ogImage === undefined || ogImage === null || (typeof ogImage === "string" && ogImage.trim() === "")) root.ogImage = "";
  else if (safeHref(ogImage) !== null && !String(ogImage).startsWith("#")) root.ogImage = String(ogImage).trim();
  else return { ok: false, error: { code: "badImage" } };
  // Blog posts have a category (one short name); other pages simply keep it empty.
  const category = rootIn.category;
  if (category === undefined || category === null) root.category = "";
  else if (typeof category === "string" && category.trim().length <= CATEGORY_MAX) root.category = category.trim().replace(/\s+/g, " ");
  else return { ok: false, error: { code: typeof category === "string" ? "tooLong" : "badValue" } };
  const content: Item[] = [];
  const error = walk(input.content ?? [], 1, { n: 0 }, content);
  if (error) return { ok: false, error };
  const data: PageData = { root: { props: root }, content };
  const json = JSON.stringify(data);
  if (json.length > LIMITS.json) return { ok: false, error: { code: "tooBig" } };
  return { ok: true, data, json };
}

/** Every widget in the page, nested ones included, in reading order. */
export function allItems(items: Item[]): Item[] {
  return items.flatMap((it) => [it, ...SLOT_PROPS[it.type].flatMap((k) => allItems((it.props[k] as Item[] | undefined) ?? []))]);
}

/** Words the project never uses (predictor-rules.md C1 and the lottery wording rules). A warning: the editor may confirm a quoted use. */
const WORDING: { word: string; re: RegExp }[] = [
  { word: "guaranteed", re: /\bguarantee(d|s)?\b/i },
  { word: "sure win", re: /\bsure[- ]win\b/i },
  { word: "sure thing", re: /\bsure thing\b/i },
  { word: "risk-free", re: /\brisk[- ]free\b/i },
  { word: "bet", re: /\bbet(s|ting)?\b/i },
  { word: "gamble", re: /\bgambl(e|es|ing)\b/i },
  { word: "can't lose", re: /\bcan['’]?t lose\b/i },
];
const TEXT_PROPS = ["text", "label", "caption", "alt", "title", "quote", "name", "role", "rows", "prefix", "suffix"];

export type WordingHit = { word: string; widget: WidgetType };

/** Project-banned words in the page's texts. "not gambling" (the disclaimer's own wording) does not count. */
export function wordingHits(data: PageData): WordingHit[] {
  const hits: WordingHit[] = [];
  for (const it of allItems(data.content)) {
    const own = TEXT_PROPS.map((k) => it.props[k]);
    const fromItems = (ARRAY_PROPS[it.type] ?? []).flatMap((k) => ((it.props[k] as Record<string, unknown>[] | undefined) ?? []).flatMap((item) => TEXT_PROPS.map((tk) => item[tk])));
    const text = [...own, ...fromItems].filter((v): v is string => typeof v === "string").join(" ").replace(/\bnot gambling\b/gi, "");
    for (const w of WORDING) if (w.re.test(text) && !hits.some((h) => h.word === w.word && h.widget === it.type)) hits.push({ word: w.word, widget: it.type });
  }
  return hits;
}

export type Blocker = { code: "emptyImage" | "missingAlt" | "emptyButton" | "emptyLink" | "emptyVideo" | "emptySection"; widget: WidgetType };

/** Things that must be fixed before publishing: an image without address or description, a button without text or link. */
export function publishBlockers(data: PageData): Blocker[] {
  const out: Blocker[] = [];
  for (const it of allItems(data.content)) {
    const s = (k: string) => (typeof it.props[k] === "string" ? (it.props[k] as string).trim() : "");
    if (it.type === "Image") {
      if (s("src") === "") out.push({ code: "emptyImage", widget: it.type });
      else if (s("alt") === "") out.push({ code: "missingAlt", widget: it.type });
    }
    if (it.type === "Gallery") {
      for (const item of (it.props.items as Record<string, unknown>[] | undefined) ?? []) {
        const src = typeof item.src === "string" ? item.src.trim() : "";
        const alt = typeof item.alt === "string" ? item.alt.trim() : "";
        if (src === "") out.push({ code: "emptyImage", widget: it.type });
        else if (alt === "") out.push({ code: "missingAlt", widget: it.type });
      }
    }
    if (it.type === "Video" && videoEmbed(it.props.url) === null) out.push({ code: "emptyVideo", widget: it.type });
    if (it.type === "SavedSection" && s("section") === "") out.push({ code: "emptySection", widget: it.type });
    if (it.type === "Button") {
      if (s("label") === "") out.push({ code: "emptyButton", widget: it.type });
      if (s("href") === "") out.push({ code: "emptyLink", widget: it.type });
    }
  }
  return out;
}

export type PageStatus = "draft" | "published" | "changed";

/** Never published: draft. Published and the draft still equals it: published. Otherwise: changed since publish. */
export function pageStatus(draftHash: string | null, publishedHash: string | null): PageStatus {
  if (publishedHash === null) return "draft";
  return draftHash === null || draftHash === publishedHash ? "published" : "changed";
}

/** An editing lock is fresh while its holder was seen within the lock minutes. */
export const lockFresh = (lockedAtMs: number | null, nowMs: number, minutes: number): boolean => lockedAtMs !== null && nowMs - lockedAtMs < minutes * 60 * 1000;
