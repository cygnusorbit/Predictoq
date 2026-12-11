"use server";

import { redirect } from "next/navigation";
import { createJoinedAccount, readPendingJoin } from "@/lib/auth/join";
import { getSettingValues } from "@/lib/settings";

/** Creates the account after a first provider sign-in, only with both Toggle-Slides on (18 or older; terms and disclaimer). */
export async function createAccountAction(fd: FormData): Promise<void> {
  const pending = await readPendingJoin();
  if (!pending) redirect("/login?error=join");
  if (fd.get("age") !== "1" || fd.get("terms") !== "1") redirect("/login/welcome?error=consent");
  const version = (await getSettingValues())["customer.termsVersion"] ?? "1";
  const r = await createJoinedAccount(pending, version);
  redirect(r.ok ? r.next : "/login?error=exists");
}
