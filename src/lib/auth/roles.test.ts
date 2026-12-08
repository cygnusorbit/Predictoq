import { describe, expect, it } from "vitest";
import { can, isRole, isTeamRole, PERMISSIONS, ROLES } from "@/lib/auth/roles";

describe("roles", () => {
  it("knows the seven starting roles", () => {
    expect([...ROLES]).toEqual(["owner", "admin", "publisher", "editor", "support", "analyst", "customer"]);
    expect(isRole("owner")).toBe(true);
    expect(isRole("root")).toBe(false);
  });

  it("owner has every permission", () => {
    for (const p of PERMISSIONS) expect(can("owner", p)).toBe(true);
  });

  it("only the owner can manage users", () => {
    for (const r of ROLES) expect(can(r, "users.manage")).toBe(r === "owner");
  });

  it("customers have no permission and are not team", () => {
    for (const p of PERMISSIONS) expect(can("customer", p)).toBe(false);
    expect(isTeamRole("customer")).toBe(false);
    expect(isTeamRole("support")).toBe(true);
  });

  it("admin can edit settings but support cannot", () => {
    expect(can("admin", "settings.edit")).toBe(true);
    expect(can("support", "settings.edit")).toBe(false);
  });
});
