"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LANG_COOKIE, isLocale } from "@/lib/locale";

export async function setLanguage(formData: FormData): Promise<void> {
  const lang = String(formData.get("lang") ?? "");
  if (!isLocale(lang)) return;
  const jar = await cookies();
  jar.set(LANG_COOKIE, lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  revalidatePath("/", "layout");
}
