import { setLanguage } from "@/app/actions";
import type { Locale } from "@/lib/locale";

type Props = { locale: Locale; label: string };

export function LangSwitch({ locale, label }: Props) {
  return (
    <form action={setLanguage} className="langsw" aria-label={label}>
      <button type="submit" name="lang" value="en" aria-pressed={locale === "en"}>EN</button>
      <button type="submit" name="lang" value="th" aria-pressed={locale === "th"}>ไทย</button>
    </form>
  );
}
