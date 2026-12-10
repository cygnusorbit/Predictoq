import { flagEmoji, type CountrySlug } from "@/lib/lottery/countries";

/** Emoji flag built from the country's two-letter code, so a new country needs no drawing. The country name next to it carries the meaning. */
export function CountryFlag({ country }: { country: CountrySlug }) {
  return (
    <span className="flag" aria-hidden="true">
      {flagEmoji(country)}
    </span>
  );
}
