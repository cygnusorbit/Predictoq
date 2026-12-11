import { describe, expect, it } from "vitest";
import { categoriesOf, rssXml, siteOrigin } from "./feed";

describe("blog feed", () => {
  it("escapes text and builds post links", () => {
    const out = rssXml("https://predictoq.com", "Predictoq blog", "News & notes", [
      { slug: "oil-<week>", title: "Oil & gas <weekly>", category: "Energy", excerpt: 'He said "hi"\u0001', publishedAt: "2026-12-10T08:00:00.000Z" },
    ]);
    expect(out).toContain("<title>Oil &amp; gas &lt;weekly&gt;</title>");
    expect(out).toContain("<link>https://predictoq.com/blog/oil-%3Cweek%3E</link>");
    expect(out).toContain("<description>He said &quot;hi&quot;</description>");
    expect(out).toContain("<pubDate>Thu, 10 Dec 2026 08:00:00 GMT</pubDate>");
    expect(out).toContain("<category>Energy</category>");
    expect(out).toContain("<description>News &amp; notes</description>");
    expect(out.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });
  it("leaves out empty category and excerpt", () => {
    const out = rssXml("https://x.test", "T", "D", [{ slug: "a", title: "A", category: "", excerpt: "", publishedAt: "2026-12-10T00:00:00Z" }]);
    expect(out).not.toContain("<category>");
    expect(out.match(/<description>/g)).toHaveLength(1);
  });
  it("uses SITE_URL only when it is a plain origin", () => {
    expect(siteOrigin("https://predictoq.com/", "http://localhost:3000/blog/rss.xml")).toBe("https://predictoq.com");
    expect(siteOrigin("", "http://localhost:3000/blog/rss.xml")).toBe("http://localhost:3000");
    expect(siteOrigin("javascript:alert(1)", "https://a.test/x")).toBe("https://a.test");
    expect(siteOrigin("https://a.test/path", "https://b.test/x")).toBe("https://b.test");
    expect(siteOrigin(undefined, "https://bad host/")).toBe("http://localhost");
  });
  it("counts categories", () => {
    expect(categoriesOf([{ category: "B" }, { category: "A" }, { category: "B" }, { category: "" }])).toEqual([{ name: "B", count: 2 }, { name: "A", count: 1 }]);
  });
});
