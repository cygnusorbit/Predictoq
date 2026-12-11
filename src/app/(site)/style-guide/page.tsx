import { redirect } from "next/navigation";

/** The style guide now lives in Settings > General > Theme, next to the colors it shows. */
export default function StyleGuideMoved(): never {
  redirect("/admin/settings/theme");
}
