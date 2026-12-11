import { describe, expect, it } from "vitest";
import { allItems, checkPageData, emptyPage, LIMITS, lockFresh, pageStatus, publishBlockers, safeHref, wordingHits, type PageData } from "@/lib/builder/pageData";

const page = (content: unknown[], root: Record<string, unknown> = {}) => ({ root: { props: root }, content });
const heading = (id: string, text = "Hello") => ({ type: "Heading", props: { id, text, level: "h2", align: "left", muted: false } });

describe("link and image addresses", () => {
  it("allows site paths, anchors and https", () => {
    expect(safeHref("/library")).toBe("/library");
    expect(safeHref("#top")).toBe("#top");
    expect(safeHref("https://www.eia.gov/petroleum/")).toBe("https://www.eia.gov/petroleum/");
  });
  it("refuses everything else", () => {
    for (const bad of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//evil.example", "http://plain.example", "https://user:pw@evil.example", "/a\\b", "/a b", "", 42, null]) expect(safeHref(bad)).toBeNull();
  });
});

describe("checking a page", () => {
  it("keeps known widgets, nested ones included, and the root fields", () => {
    const r = checkPageData(page([{ type: "Section", props: { id: "s1", background: "panel", padding: "m", content: [heading("h1")] } }], { title: "T", description: "D", indexable: false }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.root.props).toEqual({ title: "T", description: "D", indexable: false, ogImage: "", category: "" });
    expect(allItems(r.data.content).map((i) => i.type)).toEqual(["Section", "Heading"]);
    expect(JSON.parse(r.json)).toEqual(r.data);
  });
  it("drops unknown top-level keys such as old Puck zones", () => {
    const r = checkPageData({ ...page([heading("h1")]), zones: { "x:y": [] } });
    expect(r.ok && "zones" in r.data).toBe(false);
  });
  it("refuses unknown widgets, missing ids and objects inside props", () => {
    expect(checkPageData(page([{ type: "Script", props: { id: "x" } }]))).toEqual({ ok: false, error: { code: "unknownWidget", widget: "Script" } });
    expect(checkPageData(page([{ type: "Heading", props: { text: "x" } }]))).toEqual({ ok: false, error: { code: "format", widget: "Heading" } });
    expect(checkPageData(page([{ type: "Heading", props: { id: "h", text: { html: "<script>" } } }]))).toEqual({ ok: false, error: { code: "badValue", widget: "Heading" } });
  });
  it("refuses unsafe image and link addresses", () => {
    expect(checkPageData(page([{ type: "Image", props: { id: "i", src: "javascript:x", alt: "a" } }]))).toEqual({ ok: false, error: { code: "badImage", widget: "Image" } });
    expect(checkPageData(page([{ type: "Button", props: { id: "b", label: "Go", href: "data:x" } }]))).toEqual({ ok: false, error: { code: "badLink", widget: "Button" } });
  });
  it("limits nesting, count and text length", () => {
    let deep: unknown = heading("leaf");
    for (let i = 0; i < LIMITS.depth + 1; i++) deep = { type: "Section", props: { id: `s${i}`, content: [deep] } };
    expect(checkPageData(page([deep]))).toEqual({ ok: false, error: { code: "tooDeep" } });
    expect(checkPageData(page(Array.from({ length: LIMITS.items + 1 }, (_, i) => heading(`h${i}`))))).toEqual({ ok: false, error: { code: "tooMany" } });
    expect(checkPageData(page([heading("h", "x".repeat(LIMITS.text + 1))]))).toEqual({ ok: false, error: { code: "tooLong", widget: "Heading" } });
  });
  it("accepts an empty page", () => {
    expect(checkPageData(emptyPage()).ok).toBe(true);
    expect(checkPageData({ root: {}, content: [] }).ok).toBe(true);
    expect(checkPageData("nope")).toEqual({ ok: false, error: { code: "format" } });
  });
});

describe("before publishing", () => {
  const data = (content: unknown[]): PageData => {
    const r = checkPageData(page(content));
    if (!r.ok) throw new Error(r.error.code);
    return r.data;
  };
  it("warns about banned words, but not about the disclaimer's 'not gambling'", () => {
    expect(wordingHits(data([heading("h", "A guaranteed profit")]))).toEqual([{ word: "guaranteed", widget: "Heading" }]);
    expect(wordingHits(data([{ type: "Text", props: { id: "t", text: "Place your bets" } }]))).toEqual([{ word: "bet", widget: "Text" }]);
    expect(wordingHits(data([{ type: "Text", props: { id: "t", text: "A forecasting tool, not gambling. Better data, alphabet." } }]))).toEqual([]);
  });
  it("blocks an image without address or description and a button without text or link", () => {
    expect(publishBlockers(data([{ type: "Image", props: { id: "i", src: "", alt: "" } }]))).toEqual([{ code: "emptyImage", widget: "Image" }]);
    expect(publishBlockers(data([{ type: "Image", props: { id: "i", src: "/brand/logo", alt: " " } }]))).toEqual([{ code: "missingAlt", widget: "Image" }]);
    expect(publishBlockers(data([{ type: "Button", props: { id: "b", label: "", href: "" } }])).map((b) => b.code)).toEqual(["emptyButton", "emptyLink"]);
    expect(publishBlockers(data([{ type: "Image", props: { id: "i", src: "/brand/logo", alt: "Logo" } }]))).toEqual([]);
  });
});

describe("status and lock", () => {
  it("tells draft, published and changed apart", () => {
    expect(pageStatus("a", null)).toBe("draft");
    expect(pageStatus("a", "a")).toBe("published");
    expect(pageStatus("b", "a")).toBe("changed");
  });
  it("keeps a lock only while its holder was seen recently", () => {
    expect(lockFresh(1_000, 1_000 + 2 * 60_000, 3)).toBe(true);
    expect(lockFresh(1_000, 1_000 + 3 * 60_000, 3)).toBe(false);
    expect(lockFresh(null, 1_000, 3)).toBe(false);
  });
});

describe("list widgets and video", () => {
  const check = (content: unknown[]) => checkPageData({ root: { props: {} }, content });
  it("keeps list items of plain values and checks their links", () => {
    const r = check([{ type: "Links", props: { id: "l", items: [{ label: "Library", href: "/library" }] } }]);
    expect(r.ok && r.data.content[0]?.props.items).toEqual([{ label: "Library", href: "/library" }]);
    expect(check([{ type: "Links", props: { id: "l", items: [{ label: "x", href: "javascript:x" }] } }])).toEqual({ ok: false, error: { code: "badLink", widget: "Links" } });
    expect(check([{ type: "Gallery", props: { id: "g", items: [{ src: "data:x", alt: "a" }] } }])).toEqual({ ok: false, error: { code: "badImage", widget: "Gallery" } });
    expect(check([{ type: "Links", props: { id: "l", items: [{ label: { x: 1 } }] } }])).toEqual({ ok: false, error: { code: "badValue", widget: "Links" } });
    expect(check([{ type: "Links", props: { id: "l", items: Array.from({ length: LIMITS.arrayItems + 1 }, () => ({ label: "x" })) } }])).toEqual({ ok: false, error: { code: "badValue", widget: "Links" } });
  });
  it("accepts only YouTube and Vimeo videos, and blocks publishing an empty one", () => {
    expect(check([{ type: "Video", props: { id: "v", url: "https://evil.example/v.mp4" } }])).toEqual({ ok: false, error: { code: "badVideo", widget: "Video" } });
    const r = check([{ type: "Video", props: { id: "v", url: "" } }]);
    expect(r.ok && publishBlockers(r.data)).toEqual([{ code: "emptyVideo", widget: "Video" }]);
  });
  it("checks gallery images and words inside list items", () => {
    const r = check([{ type: "Gallery", props: { id: "g", items: [{ src: "/a.png", alt: "" }] } }, { type: "Accordion", props: { id: "a", items: [{ title: "Q", text: "A sure win" }] } }]);
    expect(r.ok && publishBlockers(r.data)).toEqual([{ code: "missingAlt", widget: "Gallery" }]);
    expect(r.ok && wordingHits(r.data)).toEqual([{ word: "sure win", widget: "Accordion" }]);
  });
});

describe("data widgets (B5)", () => {
  const one = (type: string, props: Record<string, unknown>) => checkPageData({ content: [{ type, props: { id: "d", ...props } }] });
  it("accepts the allowed markets and games", () => {
    expect(one("MarketTable", { title: "", group: "Energy", rows: 5 }).ok).toBe(true);
    expect(one("LotteryLatest", { game: "sg_4d", showLinks: true }).ok).toBe(true);
    expect(one("NumberFrequency", { game: "sg_toto" }).ok).toBe(true);
  });
  it("refuses other values", () => {
    expect(one("MarketTable", { group: "Metals", rows: 5 })).toEqual({ ok: false, error: { code: "badValue", widget: "MarketTable" } });
    expect(one("LotteryLatest", { game: "us_powerball" }).ok).toBe(false);
    // 4D is not drawn from a pool of numbers, so it has no frequency grid.
    expect(one("NumberFrequency", { game: "sg_4d" }).ok).toBe(false);
    expect(one("NumberFrequency", {}).ok).toBe(false);
  });
});

describe("blog category (B4)", () => {
  it("keeps a short category, tidied", () => {
    const r = checkPageData({ root: { props: { title: "", category: "  Oil   prices " } }, content: [] });
    expect(r.ok && r.data.root.props.category).toBe("Oil prices");
  });
  it("refuses a long or non-text category", () => {
    expect(checkPageData({ root: { props: { category: "x".repeat(41) } }, content: [] })).toEqual({ ok: false, error: { code: "tooLong" } });
    expect(checkPageData({ root: { props: { category: 5 } }, content: [] })).toEqual({ ok: false, error: { code: "badValue" } });
  });
});

describe("saved sections (B6)", () => {
  const one = (props: Record<string, unknown>) => checkPageData({ content: [{ type: "SavedSection", props: { id: "s", ...props } }] });
  it("names a section by address", () => {
    expect(one({ section: "promo-box" }).ok).toBe(true);
    expect(one({ section: "" }).ok).toBe(true);
    expect(one({ section: "../x" })).toEqual({ ok: false, error: { code: "badValue", widget: "SavedSection" } });
    expect(one({ section: "Promo" }).ok).toBe(false);
  });
  it("blocks publishing until a section is chosen", () => {
    const r = one({ section: "" });
    expect(r.ok && publishBlockers(r.data)).toEqual([{ code: "emptySection", widget: "SavedSection" }]);
  });
});

describe("share image (B7)", () => {
  it("keeps a site path or https address", () => {
    const r = checkPageData({ root: { props: { ogImage: " /media/3 " } }, content: [] });
    expect(r.ok && r.data.root.props.ogImage).toBe("/media/3");
    expect(checkPageData({ root: { props: { ogImage: "https://cdn.example.com/a.png" } }, content: [] }).ok).toBe(true);
  });
  it("refuses other addresses", () => {
    for (const bad of ["javascript:alert(1)", "http://x.test/a.png", "#top", "//evil.test/a.png", 5]) {
      expect(checkPageData({ root: { props: { ogImage: bad } }, content: [] })).toEqual({ ok: false, error: { code: "badImage" } });
    }
  });
});
