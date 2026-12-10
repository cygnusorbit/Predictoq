import Link from "next/link";
import { CountryFlag } from "@/components/CountryFlag";
import { Toggle } from "@/components/Toggle";
import { tr } from "@/lib/adminT";
import { COUNTRIES, COUNTRY_OF, type CountrySlug } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";
import type { SettingDef } from "@/lib/settingsDefs";
import { defHelp, defLabel } from "@/lib/settingsText";
import { getT } from "@/lib/t";

export const LOTTERY_GAMES_GROUP = "Lottery games";

const COUNTRY_NAME: Record<CountrySlug, string> = { sg: "Singapore", th: "Thailand", my: "Malaysia" };
const COUNTRY_KEY: Record<CountrySlug, string> = { sg: "sg", th: "th", my: "my" };

type Props = {
  tab: string;
  active: CountrySlug;
  defs: SettingDef[];
  /** Effective value by setting key. */
  values: Record<string, string>;
  adminDefaults: Record<string, string | null>;
};

/** Country tabs, then one rectangular box per game with its on/off switch. */
export async function LotteryGameSwitches({ tab, active, defs, values, adminDefaults }: Props) {
  const t = await getT();
  const countryName = (slug: CountrySlug) => tr(t, `app.lottery.countries.${COUNTRY_KEY[slug]}`, COUNTRY_NAME[slug]);
  const inCountry = defs.filter((d) => COUNTRY_OF[d.key.replace("lottery.game.", "") as GameCode] === active);
  return (
    <div className="stack">
      <p className="muted">{tr(t, "admin.settings.games.intro", "Switch a game off to hide it from visitors: its pages, search and picks. Signed-in team members can still open it, marked as hidden. Data collection is not affected.")}</p>
      <nav className="tabs" aria-label={tr(t, "admin.settings.games.countries", "Countries")}>
        {COUNTRIES.map((c) => (
          <Link key={c.slug} href={`/admin/settings?tab=${tab}&country=${c.slug}`} aria-current={c.slug === active ? "page" : undefined}>
            <CountryFlag country={c.slug} />
            {countryName(c.slug)}
          </Link>
        ))}
      </nav>
      <input type="hidden" name="country" value={active} />
      <div className="switchgrid">
        {inCountry.map((d) => {
          const on = (values[d.key] ?? d.factory) === "1";
          const adminDefault = adminDefaults[d.key] ?? null;
          return (
            <section key={d.key} className="panel switchbox">
              <div>
                <div className="muted">{countryName(active)}</div>
                <h3>{defLabel(t, d)}</h3>
              </div>
              <div className="muted">{defHelp(t, d)}</div>
              {adminDefault !== null ? <div className="muted">{tr(t, "admin.settings.adminDefault", "Admin default")}: {adminDefault === "1" ? tr(t, "admin.settings.on", "on") : tr(t, "admin.settings.off", "off")}</div> : null}
              <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
                <span className={on ? "badge good" : "badge warn"}>{on ? tr(t, "admin.settings.games.shown", "Shown to visitors") : tr(t, "admin.settings.games.hidden", "Hidden from visitors")}</span>
                <Toggle name={d.key} label={tr(t, "admin.settings.games.toggle", `Show ${defLabel(t, d)} to visitors`, { name: defLabel(t, d) })} defaultChecked={on} />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
