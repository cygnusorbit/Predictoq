import { describe, expect, it } from "vitest";
import { CSV_HEADERS, importCsv, parseCsv, toCsv } from "@/lib/lottery/csvImport";

const head = (g: "sg_toto" | "sg_4d" | "th_glo") => toCsv([CSV_HEADERS[g]]);

describe("vendor CSV import", () => {
  it("reads quotes, CRLF and a BOM", () => {
    expect(parseCsv('\uFEFFa,"b,c"\r\n1,"x ""y"""\r\n')).toEqual([["a", "b,c"], ["1", 'x "y"']]);
  });

  it("imports a TOTO row", () => {
    const row = ["3929", "2023-12-11", "9", "12", "21", "22", "44", "47", "31", "$1,200,779", "-", "-", "$126,398", "2", "$1,774", "98", "$333", "285", "$50", "5,612", "$25", "7,814", "$10", "108,022"];
    const out = importCsv("sg_toto", head("sg_toto") + toCsv([row]));
    expect(out.errors).toEqual([]);
    expect(out.draws[0]?.drawDate).toBe("2023-12-11");
    expect(out.draws[0]?.results.filter((r) => r.tier === "main").map((r) => r.value)).toEqual(["09", "12", "21", "22", "44", "47"]);
  });

  it("imports a 4D row and keeps leading zeros", () => {
    const row = ["1", "1986-05-31", "0838", "3277", "8586", ...Array.from({ length: 10 }, (_, i) => `000${i}`), ...Array.from({ length: 10 }, (_, i) => `100${i}`)];
    const out = importCsv("sg_4d", head("sg_4d") + toCsv([row]));
    expect(out.errors).toEqual([]);
    expect(out.draws[0]?.results[0]?.value).toBe("0838");
  });

  it("rejects a 4D number that lost its leading zero", () => {
    const row = ["1", "1986-05-31", "838", "3277", "8586", ...Array(10).fill("0001"), ...Array(10).fill("1001")];
    expect(importCsv("sg_4d", head("sg_4d") + toCsv([row])).errors.join(" ")).toContain("first");
  });

  it("imports a Thai draw from long rows", () => {
    const rows: string[][] = [];
    const add = (tier: string, count: number, digits: number, amount: string) => {
      for (let p = 1; p <= count; p++) rows.push(["2026-12-01", tier, String(p), String(p).padStart(digits, "0"), amount]);
    };
    add("first", 1, 6, "6000000"); add("second", 5, 6, "200000"); add("third", 10, 6, "80000"); add("fourth", 50, 6, "40000");
    add("fifth", 100, 6, "20000"); add("last2", 1, 2, "2000"); add("last3f", 2, 3, "4000"); add("last3b", 2, 3, "4000"); add("near1", 2, 6, "100000");
    const out = importCsv("th_glo", head("th_glo") + toCsv(rows));
    expect(out.errors).toEqual([]);
    expect(out.draws).toHaveLength(1);
    expect(out.draws[0]?.drawKey).toBe("2026-12-01");
  });

  it("explains a wrong header and a bad date", () => {
    expect(importCsv("sg_toto", "a,b\r\n1,2\r\n").errors[0]).toContain("Missing column");
    const row = ["3929", "11/12/2023", ...Array(22).fill("1")];
    expect(importCsv("sg_toto", head("sg_toto") + toCsv([row])).errors.join(" ")).toContain("YYYY-MM-DD");
  });
});
