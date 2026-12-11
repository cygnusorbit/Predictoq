import { ALL_GAMES } from "@/lib/lottery/countries";

/** "My Dashboard" (Phase A4): widgets, layouts and stars. Pure, so the rules are tested once and shared. */

export const DASH_WIDGETS = ["favorites", "myNumbers", "markets", "health"] as const;
export type DashWidget = (typeof DASH_WIDGETS)[number];
export type LayoutEntry = { id: DashWidget; on: boolean };

export const FAVORITE_KINDS = ["series", "lottery"] as const;
export type FavoriteKind = (typeof FAVORITE_KINDS)[number];

/** Market rows on the dashboard's Market overview. */
export const OVERVIEW_ROWS = 8;

const isWidget = (v: unknown): v is DashWidget => typeof v === "string" && (DASH_WIDGETS as readonly string[]).includes(v);

/** The layout a new person starts with: every widget on, in the listed order. */
export const defaultLayout = (): LayoutEntry[] => DASH_WIDGETS.map((id) => ({ id, on: true }));

/**
 * A saved layout made safe: unknown or repeated widgets dropped, widgets added since it was saved
 * appended (switched on), so a new widget reaches everyone without a reset.
 */
export function cleanLayout(raw: unknown): LayoutEntry[] {
  const seen = new Set<DashWidget>();
  const out: LayoutEntry[] = [];
  if (Array.isArray(raw)) {
    for (const e of raw) {
      if (typeof e !== "object" || e === null) continue;
      const { id, on } = e as { id?: unknown; on?: unknown };
      if (!isWidget(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, on: on !== false });
    }
  }
  for (const id of DASH_WIDGETS) if (!seen.has(id)) out.push({ id, on: true });
  return out;
}

export function parseLayout(json: string | null | undefined): LayoutEntry[] {
  if (!json) return defaultLayout();
  try {
    return cleanLayout(JSON.parse(json));
  } catch {
    return defaultLayout();
  }
}

export type LayoutOp = "show" | "hide" | "up" | "down";
export const isLayoutOp = (v: unknown): v is LayoutOp => v === "show" || v === "hide" || v === "up" || v === "down";

/** One change from the "Customize" panel. Moving past either end changes nothing. */
export function changeLayout(layout: LayoutEntry[], id: unknown, op: LayoutOp): LayoutEntry[] {
  const list = cleanLayout(layout);
  const i = list.findIndex((e) => e.id === id);
  if (i < 0) return list;
  if (op === "show" || op === "hide") return list.map((e, k) => (k === i ? { ...e, on: op === "show" } : e));
  const j = op === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** A star may point at a market series code or a lottery game code, nothing else. */
export function validFavorite(kind: unknown, ref: unknown): kind is FavoriteKind {
  if (typeof ref !== "string") return false;
  if (kind === "series") return /^[A-Z0-9_]{1,40}$/.test(ref);
  if (kind === "lottery") return (ALL_GAMES as readonly string[]).includes(ref);
  return false;
}

/** Days between a data date (YYYY-MM-DD) and today, for the Data health widget; null when there is no date. */
export function daysSince(date: string | null | undefined, today: string): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;
  const ms = Date.parse(`${today.slice(0, 10)}T00:00:00Z`) - Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 86_400_000)) : null;
}
