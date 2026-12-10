import Link from "next/link";
import { LOTTERY_GAMES_GROUP, LotteryGameSwitches } from "@/components/LotteryGameSwitches";
import { Toggle } from "@/components/Toggle";
import { requirePermission } from "@/lib/auth/current";
import { COUNTRIES, type CountrySlug } from "@/lib/lottery/countries";
import { tr } from "@/lib/adminT";
import { getStoredSettings } from "@/lib/settings";
import { findDef, groupSlug, groupedDefs, HIDDEN_GROUPS } from "@/lib/settingsDefs";
import { defHelp, defLabel, defNote, groupLabel, unitLabel } from "@/lib/settingsText";
import { getT } from "@/lib/t";
import { saveSettings } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string; tab?: string; country?: string }> };

export default async function SettingsPage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { saved, error, tab, country } = await searchParams;
  const t = await getT();
  const stored = await getStoredSettings();
  const groups = groupedDefs(HIDDEN_GROUPS);
  const active = groups.find((g) => groupSlug(g.group) === tab) ?? groups[0]!;
  const activeSlug = groupSlug(active.group);
  const isGames = active.group === LOTTERY_GAMES_GROUP;
  const activeCountry: CountrySlug = COUNTRIES.find((c) => c.slug === country)?.slug ?? COUNTRIES[0]!.slug;
  return (
    <div className="stack">
      <h1>{tr(t, "admin.settings.title", "Settings")}</h1>
      <p className="muted">{tr(t, "admin.settings.intro", "Each setting shows its factory default and the admin default you saved. \"Save as admin default\" keeps the current values as your defaults. \"Reset this tab\" returns the open tab to those defaults. Each tab is saved on its own, so save before you switch tabs.")}</p>
      {saved ? <div className="notice good" role="status">{saved === "reset" ? tr(t, "admin.settings.savedReset", "Reset done.") : tr(t, "admin.settings.saved", "Saved.")}</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}
      <nav className="tabs" aria-label={tr(t, "admin.settings.groupsLabel", "Settings groups")}>
        {groups.map((g) => (
          <Link key={g.group} href={`/admin/settings?tab=${groupSlug(g.group)}`} aria-current={groupSlug(g.group) === activeSlug ? "page" : undefined}>
            {groupLabel(t, g.group)}
          </Link>
        ))}
      </nav>
      <form action={saveSettings} className="stack">
        <input type="hidden" name="tab" value={activeSlug} />
        {[active].map(({ group, defs }) => (
          <section key={group} className="panel">
            <h2>{groupLabel(t, group)}</h2>
            {isGames ? (
              <LotteryGameSwitches
                tab={activeSlug}
                active={activeCountry}
                defs={defs}
                values={Object.fromEntries(defs.map((d) => [d.key, stored.get(d.key)?.value ?? d.factory]))}
                adminDefaults={Object.fromEntries(defs.map((d) => [d.key, stored.get(d.key)?.adminDefault ?? null]))}
              />
            ) : null}
            <div className="stack">
              {(isGames ? [] : defs).map((d) => {
                const row = stored.get(d.key);
                const value = row?.value ?? d.factory;
                const adminDefault = row?.adminDefault ?? null;
                // Minimum + maximum accuracy are one range row: the maximum has no row of its own.
                if (d.key === "alerts.maxAccuracy") return null;
                const maxDef = d.key === "alerts.threshold" ? findDef("alerts.maxAccuracy") : undefined;
                const maxRow = maxDef ? stored.get(maxDef.key) : undefined;
                const maxValue = maxRow?.value ?? maxDef?.factory ?? "";
                const maxAdminDefault = maxRow?.adminDefault ?? null;
                const title = maxDef ? tr(t, "admin.settings.accuracyRange", "Accuracy range") : defLabel(t, d);
                const onOff = (v: string) => (v === "1" ? tr(t, "admin.settings.on", "on") : tr(t, "admin.settings.off", "off"));
                const description = maxDef
                  ? tr(t, "admin.settings.accuracyRangeHelp", "An alert is considered only when a pattern's past accuracy is inside this range. Use 100 as the upper value for no upper limit.")
                  : defHelp(t, d);
                return (
                  <div key={d.key} className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div className="grow" style={{ minWidth: 220 }}>
                      <div><strong>{title}</strong> {d.note ? <span className="badge warn">{defNote(t, d.note)}</span> : null}</div>
                      <div className="muted">{description}</div>
                      <div className="muted">
                        {tr(t, "admin.settings.factoryDefault", "Factory default")}: {maxDef ? `${d.factory} % – ${maxDef.factory} %` : d.kind === "bool" ? onOff(d.factory) : `${d.factory}${d.unit ? ` ${unitLabel(t, d.unit)}` : ""}`}
                        {adminDefault !== null ? ` · ${tr(t, "admin.settings.adminDefault", "Admin default")}: ${maxDef ? `${adminDefault} % – ${maxAdminDefault ?? maxDef.factory} %` : d.kind === "bool" ? onOff(adminDefault) : adminDefault}` : ""}
                      </div>
                    </div>
                    {d.kind === "bool" ? (
                      <Toggle name={d.key} label={defLabel(t, d)} defaultChecked={value === "1"} />
                    ) : (
                      maxDef ? (
                        <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <span className="muted">{tr(t, "admin.settings.from", "From")}</span>
                          <input name={d.key} defaultValue={value} inputMode="decimal" className="input" style={{ width: 80 }} aria-label={tr(t, "admin.settings.accuracyFrom", "Accuracy from")} />
                          <span>%</span>
                          <span className="muted">{tr(t, "admin.settings.to", "to")}</span>
                          <input name={maxDef.key} defaultValue={maxValue} inputMode="decimal" className="input" style={{ width: 80 }} aria-label={tr(t, "admin.settings.accuracyTo", "Accuracy to")} />
                          <span>%</span>
                        </div>
                      ) : (
                        <input name={d.key} defaultValue={value} inputMode="decimal" className="input" style={{ width: 110 }} aria-label={defLabel(t, d)} />
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <div className="row">
          <button type="submit" name="intent" value="save" className="btn primary">{tr(t, "admin.settings.save", "Save")}</button>
          <button type="submit" name="intent" value="default" className="btn">{tr(t, "admin.settings.saveDefault", "Save as admin default")}</button>
          <button type="submit" name="intent" value="reset" className="btn danger">{tr(t, "admin.settings.reset", "Reset this tab")}</button>
        </div>
      </form>
    </div>
  );
}
