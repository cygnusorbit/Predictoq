import type { FavoriteKind } from "./rules";

/** What a page needs to draw stars: whether they show at all, who is looking, and which are on. */
export type StarState = { show: boolean; signedIn: boolean; on: Set<string> };

export const starKey = (kind: FavoriteKind, ref: string): string => `${kind}:${ref}`;
