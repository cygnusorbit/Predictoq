import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderMarkup } from "@/lib/builder/markup";

const html = (s: string) => renderToStaticMarkup(<>{renderMarkup(s)}</>);

describe("text formatting", () => {
  it("makes paragraphs, lists, bold, italic and safe links", () => {
    expect(html("One\n\nTwo")).toBe("<p>One</p><p>Two</p>");
    expect(html("- a\n- b")).toBe("<ul><li>a</li><li>b</li></ul>");
    expect(html("**big** and *slanted*")).toBe("<p><strong>big</strong> and <em>slanted</em></p>");
    expect(html("See [the library](/library).")).toBe('<p>See <a href="/library">the library</a>.</p>');
    expect(html("[EIA](https://www.eia.gov/)")).toBe('<p><a href="https://www.eia.gov/" rel="noopener noreferrer">EIA</a></p>');
  });
  it("never produces HTML from the text, and keeps unsafe links as plain text", () => {
    expect(html("<script>alert(1)</script>")).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(html("[x](javascript:alert(1))")).toBe("<p>[x](javascript:alert(1))</p>");
    expect(html('[x](/a"onmouseover="y)')).not.toContain('onmouseover="y"');
  });
});
