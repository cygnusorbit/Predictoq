"use server";

import { getCurrentMember } from "@/lib/auth/member";
import { cleanList, validListKey } from "@/lib/myNumbers/rules";
import { readList, writeList } from "@/lib/myNumbers/store";

export type MyNumbersRead = { signedIn: false } | { signedIn: true; items: string[] } | { signedIn: true; error: true };

/** The signed-in person's copy of one "My numbers" list. Visitors get signedIn:false and keep the browser copy. */
export async function readMyNumbers(key: string): Promise<MyNumbersRead> {
  const member = await getCurrentMember();
  if (!member) return { signedIn: false };
  if (!validListKey(key)) return { signedIn: true, error: true };
  try {
    return { signedIn: true, items: await readList(member.id, key) };
  } catch {
    return { signedIn: true, error: true };
  }
}

/** Saves one list to the account. Returns false for visitors, bad input or a database problem, so the box can say so. */
export async function saveMyNumbers(key: string, items: unknown): Promise<boolean> {
  const member = await getCurrentMember();
  if (!member || !validListKey(key)) return false;
  try {
    await writeList(member.id, key, cleanList(items));
    return true;
  } catch {
    return false;
  }
}
