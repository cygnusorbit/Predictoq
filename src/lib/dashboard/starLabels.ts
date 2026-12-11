import type { StarLabels } from "@/components/FavoriteStar";
import { tr } from "@/lib/adminT";
import type { T } from "@/lib/t";

/** Texts of the star button, read once on the server. {name} is the market or game. */
export const starLabels = (t: T): StarLabels => ({
  add: tr(t, "app.star.add", "Add {name} to My Dashboard"),
  remove: tr(t, "app.star.remove", "Remove {name} from My Dashboard"),
  signIn: tr(t, "app.star.signIn", "Sign in to follow {name}"),
  full: tr(t, "app.star.full", "You have the most stars allowed. Remove one first."),
  failed: tr(t, "app.star.failed", "Could not save. Please try again."),
});
