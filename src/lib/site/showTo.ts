/** "Show to" rules for menu items and builder widgets. Pure, tested. The server leaves hidden things out of the page. */

export const SHOW_TO = ["all", "visitors", "members", "team"] as const;
export type ShowTo = (typeof SHOW_TO)[number];
/** Who is looking: a visitor (not signed in), a signed-in customer, or a signed-in team member. */
export type Viewer = "visitor" | "member" | "team";

export const isShowTo = (v: unknown): v is ShowTo => typeof v === "string" && (SHOW_TO as readonly string[]).includes(v);

/** Everyone sees "all". "visitors" is for people not signed in (a Sign in prompt, say). Team members count as signed in. */
export function visibleTo(rule: unknown, viewer: Viewer): boolean {
  const r = isShowTo(rule) ? rule : "all";
  if (r === "all") return true;
  if (r === "visitors") return viewer === "visitor";
  if (r === "members") return viewer !== "visitor";
  return viewer === "team";
}
