/** Rules for "My numbers" lists, shared by the browser copy and the account copy (Phase A3). */

/** Most numbers kept in one list; the search boxes already keep 30. */
export const MAX_ITEMS = 30;
/** A list is named by the key the browser already used, so one rule covers every game. */
export const LIST_KEY = /^predictoq\.[a-z0-9_]+(\.[a-z0-9_]+){0,3}$/;
/** One saved number: digits, single spaces and "+", as every search box writes them. */
const ITEM = /^[0-9]+( [0-9]+)*( \+ [0-9]+)?$/;

export const validListKey = (key: unknown): key is string => typeof key === "string" && key.length <= 80 && LIST_KEY.test(key);

/** Keeps strings that look like saved numbers (and pass the box's own check), drops repeats, keeps the first MAX_ITEMS. */
export function cleanList(list: unknown, valid: (x: string) => boolean = () => true): string[] {
  if (!Array.isArray(list)) return [];
  const ok = list.filter((x): x is string => typeof x === "string" && x.length <= 40 && ITEM.test(x) && valid(x));
  return Array.from(new Set(ok)).slice(0, MAX_ITEMS);
}

/** Reads a stored list (JSON text); anything broken reads as empty. */
export function parseList(raw: string | null | undefined, valid?: (x: string) => boolean): string[] {
  if (!raw) return [];
  try {
    return cleanList(JSON.parse(raw), valid);
  } catch {
    return [];
  }
}

/**
 * Which game a saved list belongs to, from the key the search box used:
 * predictoq.4d.numbers (Singapore 4D), predictoq.4d.numbers.<game>, predictoq.gold.numbers.<game>,
 * predictoq.toto.numbers (Singapore TOTO) and predictoq.<game>.numbers.
 */
export function gameOfListKey(key: string, games: readonly string[]): string | null {
  if (key === "predictoq.4d.numbers") return "sg_4d";
  if (key === "predictoq.toto.numbers") return "sg_toto";
  const tail = /^predictoq\.(?:4d|gold)\.numbers\.([a-z0-9_]+)$/.exec(key)?.[1] ?? /^predictoq\.([a-z0-9_]+)\.numbers$/.exec(key)?.[1];
  return tail !== undefined && games.includes(tail) ? tail : null;
}
