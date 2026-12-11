import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { flatten, type Messages } from "@/lib/translationStatus";

/**
 * Every text written as tr(t, "key", "English") must exist in messages/en.json. A missing key still shows the
 * English fallback, but the translator logs a MISSING_MESSAGE error, and the text never reaches the Thai file or the
 * Languages page. (Keys built at run time, such as admin.builder.${key}, are not seen by this scan.)
 */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(d.name) && !/\.test\.tsx?$/.test(d.name) ? [p] : [];
  });
}

describe("admin texts", () => {
  it("has every tr() key in messages/en.json", () => {
    const known = new Set(Object.keys(flatten(en as Messages)));
    const missing: string[] = [];
    for (const file of sourceFiles(join(process.cwd(), "src"))) {
      for (const m of readFileSync(file, "utf8").matchAll(/\btr\(\s*t\s*,\s*"([^"$]+)"/g)) {
        if (!known.has(m[1]!)) missing.push(`${m[1]} in ${file.slice(file.indexOf("src/"))}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("texts behind helpers", () => {
  const known = new Set(Object.keys(flatten(en as Messages)));
  it("has every x() key of a file's const x = ... tr(t, `<prefix>.${key}`) helper", () => {
    const missing: string[] = [];
    for (const file of sourceFiles(join(process.cwd(), "src"))) {
      const src = readFileSync(file, "utf8");
      const prefix = /const x = \([^)]*\)[^=]*=>\s*tr\(t, `([\w.]+)\.\$\{key\}`/.exec(src)?.[1];
      if (!prefix) continue;
      for (const m of src.matchAll(/\bx\(\s*"([\w.]+)"/g)) if (!known.has(`${prefix}.${m[1]}`)) missing.push(`${prefix}.${m[1]} in ${file.slice(file.indexOf("src/"))}`);
    }
    expect(missing).toEqual([]);
  });
  it("has every site builder label, for pages and for blog posts", async () => {
    const { makeConfig } = await import("@/lib/builder/widgets");
    const missing = new Set<string>();
    for (const kind of ["page", "post"]) makeConfig((key, english) => (known.has(`admin.builder.${key}`) ? english : (missing.add(`admin.builder.${key}`), english)), kind);
    expect([...missing]).toEqual([]);
  });
});
