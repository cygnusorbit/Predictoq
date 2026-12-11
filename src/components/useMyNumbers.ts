"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { readMyNumbers, saveMyNumbers } from "@/app/actions/myNumbers";
import { cleanList, parseList } from "@/lib/myNumbers/rules";

/**
 * A "My numbers" list. Visitors keep it in this browser. Signed-in people keep it in their account,
 * so it follows them to every device; on the first sign-in the browser list is copied to the account
 * and removed from the browser, so the next person on a shared computer does not see it.
 * Storage can be blocked, so every browser access is guarded.
 */
export function useMyNumbers(storeKey: string, valid: (x: string) => boolean, enabled = true): [string[], Dispatch<SetStateAction<string[]>>] {
  const [saved, setSaved] = useState<string[]>([]);
  const mode = useRef<"wait" | "browser" | "account">("wait");
  // The list as the account last had it, so loading it does not send it straight back.
  const synced = useRef("");
  const check = useRef(valid);
  check.current = valid;

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    mode.current = "wait";
    let local: string[] = [];
    try {
      local = parseList(window.localStorage.getItem(storeKey), check.current);
    } catch {
      // keep the empty list
    }
    setSaved(local);
    readMyNumbers(storeKey)
      .then(async (r) => {
        if (!live) return;
        if (!r.signedIn) {
          mode.current = "browser";
          return;
        }
        if ("error" in r) {
          // The account could not be read: keep working from the browser copy for this visit.
          mode.current = "browser";
          return;
        }
        const mine = cleanList(r.items, check.current);
        if (mine.length === 0 && local.length > 0) {
          synced.current = JSON.stringify(local);
          if (await saveMyNumbers(storeKey, local)) {
            try {
              window.localStorage.removeItem(storeKey);
            } catch {
              // nothing to remove
            }
          }
          if (!live) return;
          mode.current = "account";
          return;
        }
        mode.current = "account";
        synced.current = JSON.stringify(mine);
        setSaved(mine);
      })
      .catch(() => {
        if (live) mode.current = "browser";
      });
    return () => {
      live = false;
    };
  }, [storeKey, enabled]);

  useEffect(() => {
    if (!enabled || mode.current === "wait") return;
    if (mode.current === "account") {
      const json = JSON.stringify(saved);
      if (json === synced.current) return;
      synced.current = json;
      void saveMyNumbers(storeKey, saved);
      return;
    }
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(saved));
    } catch {
      // the list still works for this visit
    }
  }, [saved, storeKey, enabled]);

  return [saved, setSaved];
}
