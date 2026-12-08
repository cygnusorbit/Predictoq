import { describe, expect, it } from "vitest";
import { inspectImage } from "@/lib/brandAsset";

const MAX = 200 * 1024;

function png(width: number, height: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  b.set([0, 0, 0, 13], 8);
  b.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

const svg = (body: string) => new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`);

describe("inspectImage", () => {
  it("accepts a normal PNG logo and reads its size", () => {
    expect(inspectImage("logo", png(400, 100), MAX)).toEqual({ ok: true, mime: "image/png", width: 400, height: 100 });
  });

  it("refuses tiny and huge PNGs", () => {
    expect(inspectImage("logo", png(16, 16), MAX).ok).toBe(false);
    expect(inspectImage("logo", png(5000, 100), MAX).ok).toBe(false);
  });

  it("needs a square PNG of 64 pixels or more for the icon", () => {
    expect(inspectImage("icon", png(128, 128), MAX).ok).toBe(true);
    expect(inspectImage("icon", png(128, 64), MAX).ok).toBe(false);
    expect(inspectImage("icon", png(48, 48), MAX).ok).toBe(false);
    expect(inspectImage("icon", svg("<circle r='3'/>"), MAX).ok).toBe(false);
  });

  it("refuses files over the size limit and empty files", () => {
    expect(inspectImage("logo", png(400, 100), 10).ok).toBe(false);
    expect(inspectImage("logo", new Uint8Array(0), MAX).ok).toBe(false);
  });

  it("accepts a clean SVG logo", () => {
    expect(inspectImage("logo", svg("<circle cx='5' cy='5' r='4'/>"), MAX)).toEqual({ ok: true, mime: "image/svg+xml" });
  });

  it("refuses SVG with scripts, handlers or outside references", () => {
    for (const bad of [
      "<script>alert(1)</script>",
      "<circle onclick='x()' r='3'/>",
      "<a href='https://example.org'><circle r='3'/></a>",
      "<use xlink:href='data:image/svg+xml;base64,AAAA'/>",
      "<foreignObject><div/></foreignObject>",
      "<style>@import url(https://example.org/a.css);</style>",
    ]) {
      expect(inspectImage("logo", svg(bad), MAX).ok).toBe(false);
    }
  });

  it("allows references that stay inside the file", () => {
    expect(inspectImage("logo", svg("<defs><g id='a'/></defs><use href='#a'/>"), MAX).ok).toBe(true);
  });

  it("refuses other file types whatever their name", () => {
    expect(inspectImage("logo", new TextEncoder().encode("GIF89a......"), MAX).ok).toBe(false);
    expect(inspectImage("logo", new TextEncoder().encode("<html><svg></svg></html>"), MAX).ok).toBe(false);
  });
});
