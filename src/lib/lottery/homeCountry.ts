import type { CountrySlug } from "@/lib/lottery/countries";

/** The country the home page opens on when the address names none (Thailand is the home market). */
export const DEFAULT_HOME_COUNTRY: CountrySlug = "th";

/** Cookie that remembers the country a visitor last chose in the home page menu. It holds a country code and nothing else. */
export const HOME_COUNTRY_COOKIE = "pq_country";

/**
 * Which country the home page shows: the first of `wanted` (address, then remembered choice) that is available,
 * otherwise `fallback` (the admin setting), otherwise the first available one. Nothing when no country is available.
 */
export function pickHomeCountry(wanted: Array<string | undefined>, available: CountrySlug[], fallback: string = DEFAULT_HOME_COUNTRY): CountrySlug | undefined {
  for (const w of wanted) {
    const hit = available.find((slug) => slug === w);
    if (hit !== undefined) return hit;
  }
  return available.find((slug) => slug === fallback) ?? available[0];
}
