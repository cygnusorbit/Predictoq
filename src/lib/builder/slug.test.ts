import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkSlug, cleanTitle, RESERVED_SLUGS, slugFromTitle } from "@/lib/builder/slug";

describe("page address", () => {
  it("accepts small letters, digits and single dashes", () => {
    expect(checkSlug("about")).toEqual({ ok: true, slug: "about" });
    expect(checkSlug(" How-It-Works ")).toEqual({ ok: true, slug: "how-it-works" });
    expect(checkSlug("faq-2027")).toEqual({ ok: true, slug: "faq-2027" });
  });
  it("refuses empty, badly formed and too long addresses", () => {
    expect(checkSlug("")).toEqual({ ok: false, code: "empty" });
    for (const bad of ["-about", "about-", "a--b", "a b", "a/b", "../admin", "a_b", "ราคา"]) expect(checkSlug(bad)).toEqual({ ok: false, code: "format" });
    expect(checkSlug("a".repeat(81))).toEqual({ ok: false, code: "tooLong" });
  });
  it("refuses every address the app uses", () => {
    for (const s of ["markets", "library", "lottery", "login", "account", "admin", "api", "blog", "dashboard"]) expect(checkSlug(s)).toEqual({ ok: false, code: "reserved" });
  });
  it("reserves every top-level folder of the public site", () => {
    const dir = join(process.cwd(), "src/app/(site)");
    const folders = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("[") && !d.name.startsWith("("));
    for (const f of folders) expect(RESERVED_SLUGS as readonly string[]).toContain(f.name);
  });
});

describe("address from title", () => {
  it("makes an address from a title", () => {
    expect(slugFromTitle("About Predictoq!")).toBe("about-predictoq");
    expect(slugFromTitle("  FAQ & help  ")).toBe("faq-help");
    expect(slugFromTitle("Café menu")).toBe("cafe-menu");
    expect(slugFromTitle("ราคาน้ำมัน")).toBe("");
  });
});

describe("page title", () => {
  it("trims and limits the title", () => {
    expect(cleanTitle("  How   it works ")).toBe("How it works");
    expect(cleanTitle("   ")).toBeNull();
    expect(cleanTitle("x".repeat(201))).toBeNull();
  });
});
