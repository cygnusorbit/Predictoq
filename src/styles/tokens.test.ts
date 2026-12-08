import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx|css)$/.test(name)) out.push(full);
  }
  return out;
}

describe("design tokens", () => {
  it("keeps raw hex colors in tokens.css only", () => {
    const offenders: string[] = [];
    for (const file of walk("src")) {
      if (file.endsWith("tokens.css")) continue;
      const text = readFileSync(file, "utf8");
      if (/#[0-9a-fA-F]{3,8}\b/.test(text)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it("defines the dark and light themes", () => {
    const css = readFileSync("src/styles/tokens.css", "utf8");
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain('[data-theme="light"]');
  });
});
