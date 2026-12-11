import { describe, expect, it } from "vitest";
import { checkMenuInput, menuForViewer, type MenuRow } from "@/lib/site/menuRules";

const row = (over: Partial<MenuRow>): MenuRow => ({ id: 1, location: "main", position: 1, labelEn: "Home", labelTh: "", href: "/", icon: "home", showTo: "all", ...over });

describe("menu items", () => {
  it("accepts a clean item and refuses bad labels, links, icons and rules", () => {
    expect(checkMenuInput({ labelEn: " Markets ", labelTh: "ตลาด", href: "/markets", icon: "chart", showTo: "all" })).toEqual({ ok: true, value: { labelEn: "Markets", labelTh: "ตลาด", href: "/markets", icon: "chart", showTo: "all" } });
    expect(checkMenuInput({ labelEn: "", labelTh: "", href: "/", icon: "home", showTo: "all" })).toEqual({ ok: false, code: "label" });
    expect(checkMenuInput({ labelEn: "x", labelTh: "", href: "javascript:alert(1)", icon: "home", showTo: "all" })).toEqual({ ok: false, code: "href" });
    expect(checkMenuInput({ labelEn: "x", labelTh: "", href: "/", icon: "rocket", showTo: "all" })).toEqual({ ok: false, code: "icon" });
    expect(checkMenuInput({ labelEn: "x", labelTh: "", href: "/", icon: "home", showTo: "admins" })).toEqual({ ok: false, code: "showTo" });
  });
  it("shows each viewer their items, in order, in their language", () => {
    const rows = [row({ id: 2, position: 2, labelEn: "Members", href: "/dashboard", showTo: "members" }), row({ id: 1, position: 1, labelTh: "หน้าแรก" }), row({ id: 3, position: 3, labelEn: "Team", href: "/admin", showTo: "team" })];
    expect(menuForViewer(rows, "visitor", { lottery: true, lang: "en" }).map((i) => i.label)).toEqual(["Home"]);
    expect(menuForViewer(rows, "member", { lottery: true, lang: "th" }).map((i) => i.label)).toEqual(["หน้าแรก", "Members"]);
    expect(menuForViewer(rows, "team", { lottery: true, lang: "en" }).map((i) => i.label)).toEqual(["Home", "Members", "Team"]);
  });
  it("hides lottery links while the lottery module is off", () => {
    const rows = [row({}), row({ id: 2, position: 2, labelEn: "Lottery", href: "/lottery" }), row({ id: 3, position: 3, labelEn: "4D", href: "/lottery/game/sg-4d" })];
    expect(menuForViewer(rows, "visitor", { lottery: false, lang: "en" }).map((i) => i.href)).toEqual(["/"]);
  });
});
