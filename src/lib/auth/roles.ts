export const ROLES = ["owner", "admin", "publisher", "editor", "support", "analyst", "customer"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = ["admin.view", "users.view", "users.manage", "settings.edit", "audit.view", "pages.view", "pages.edit", "pages.publish", "menus.edit"] as const;
export type Permission = (typeof PERMISSIONS)[number];

const MATRIX: Record<Role, readonly Permission[]> = {
  owner: PERMISSIONS,
  admin: ["admin.view", "users.view", "settings.edit", "audit.view", "pages.view", "pages.edit", "pages.publish", "menus.edit"],
  publisher: ["admin.view", "pages.view", "pages.edit", "pages.publish", "menus.edit"],
  editor: ["admin.view", "pages.view", "pages.edit"],
  support: ["admin.view", "users.view"],
  analyst: ["admin.view", "audit.view"],
  customer: [],
};

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** Team roles may use /admin. Customers never can. */
export function isTeamRole(role: Role): boolean {
  return role !== "customer";
}

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role].includes(permission);
}
