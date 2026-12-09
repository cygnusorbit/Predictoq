import { redirect } from "next/navigation";

/** The style guide now lives in Admin > Theme, next to the colors it shows. */
export default function StyleGuideMoved(): never {
  redirect("/admin/theme");
}
