import { describe, expect, it } from "vitest";
import { exportCsv } from "@/lib/lottery/csvExport";
import { CSV_HEADERS, importCsv, toCsv, type CsvGame } from "@/lib/lottery/csvImport";
import type { DrawInput } from "@/lib/lottery/normalize";

const toExport = (d: DrawInput) => ({ drawKey: d.drawKey, drawDate: d.drawDate, details: JSON.stringify(d.details), results: d.results });
const sample = (game: CsvGame, csv: string) => {
  const out = importCsv(game, csv);
  expect(out.errors).toEqual([]);
  return out.draws;
};
const roundTrip = (game: CsvGame, csv: string) => {
  const first = sample(game, csv);
  const again = sample(game, exportCsv(game, first.map(toExport)));
  expect(again).toEqual(first);
};

describe("CSV export", () => {
  it("round-trips TOTO", () => {
    const row = ["3929", "2023-12-11", "9", "12", "21", "22", "44", "47", "31", "1200779", "-", "-", "126398", "2", "1774", "98", "333", "285", "50", "5612", "25", "7814", "10", "108022"];
    roundTrip("sg_toto", toCsv([CSV_HEADERS.sg_toto, row]));
  });
  it("round-trips 4D with leading zeros", () => {
    const row = ["1", "1986-05-31", "0838", "3277", "8586", ...Array.from({ length: 10 }, (_, i) => `000${i}`), ...Array.from({ length: 10 }, (_, i) => `100${i}`)];
    roundTrip("sg_4d", toCsv([CSV_HEADERS.sg_4d, row]));
  });
  it("round-trips a Thai draw", () => {
    const rows: string[][] = [];
    const add = (tier: string, count: number, digits: number, amount: string) => {
      for (let p = 1; p <= count; p++) rows.push(["2026-12-01", tier, String(p), String(p).padStart(digits, "0"), amount]);
    };
    add("first", 1, 6, "6000000.00"); add("second", 5, 6, "200000.00"); add("third", 10, 6, "80000.00"); add("fourth", 50, 6, "40000.00");
    add("fifth", 100, 6, "20000.00"); add("last2", 1, 2, "2000.00"); add("last3f", 2, 3, "4000.00"); add("last3b", 2, 3, "4000.00"); add("near1", 2, 6, "100000.00");
    roundTrip("th_glo", toCsv([CSV_HEADERS.th_glo, ...rows]));
  });
  it("can write the header alone as a template", () => {
    expect(exportCsv("th_glo", [], true)).toBe("draw_date,tier,position,number,prize_amount\r\n");
  });
});
