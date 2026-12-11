import { redirect } from "next/navigation";
import { LOTTERY_GAMES_GROUP, LotteryGameSwitches } from "@/components/LotteryGameSwitches";
import { Toggle } from "@/components/Toggle";
import { requirePermission } from "@/lib/auth/current";
import { tr } from "@/lib/adminT";
import { getStoredSettings } from "@/lib/settings";
import { findDef, groupedDefs, HIDDEN_GROUPS, type SettingDef } from "@/lib/settingsDefs";
import { pickSection } from "@/lib/settingsNav";
import { sectionsFor } from "@/lib/settingsSections";
import { defHelp, defLabel, defNote, groupLabel, optionLabel, unitLabel } from "@/lib/settingsText";
import { getT } from "@/lib/t";
import { saveSettings } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string; tab?: string; section?: string }> };

export default async function SettingsPage({ searchParams }: Props) {
  const user = await requirePermission("admin.view");
  const { saved, error, tab, section } = await searchParams;
  const t = await getT();
  const stored = await getStoredSettings();
  const open = pickSection(sectionsFor(user.role), "/admin/settings", tab ?? null, section ?? null);
  if (!open) redirect("/admin?denied=1");
  // A section that is a page of its own (Users, Theme, Lottery data...) opens that page.
  const activeGroup = groupedDefs(HIDDEN_GROUPS).find((g) => g.group === open.group);
  if (!activeGroup) redirect(open.href);
  const valueOf = (d: SettingDef) => stored.get(d.key)?.value ?? d.factory;
  const adminDefaultOf = (d: SettingDef) => stored.get(d.key)?.adminDefault ?? null;
  const onOff = (v: string) => (v === "1" ? tr(t, "admin.settings.on", "on") : tr(t, "admin.settings.off", "off"));

  const settingRow = (d: SettingDef) => {
    const value = valueOf(d);
    const adminDefault = adminDefaultOf(d);
    // Minimum + maximum accuracy are one range row: the maximum has no row of its own.
    if (d.key === "alerts.maxAccuracy") return null;
    const maxDef = d.key === "alerts.threshold" ? findDef("alerts.maxAccuracy") : undefined;
    const maxRow = maxDef ? stored.get(maxDef.key) : undefined;
    const maxValue = maxRow?.value ?? maxDef?.factory ?? "";
    const maxAdminDefault = maxRow?.adminDefault ?? null;
    const title = maxDef ? tr(t, "admin.settings.accuracyRange", "Accuracy range") : defLabel(t, d);
    const description = maxDef
      ? tr(t, "admin.settings.accuracyRangeHelp", "An alert is considered only when a pattern's past accuracy is inside this range. Use 100 as the upper value for no upper limit.")
      : defHelp(t, d);
    return (
      <div key={d.key} className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div className="grow" style={{ minWidth: 220 }}>
          <div><strong>{title}</strong> {d.note ? <span className="badge warn">{defNote(t, d.note)}</span> : null}</div>
          <div className="muted">{description}</div>
          <div className="muted">
            {tr(t, "admin.settings.factoryDefault", "Factory default")}: {maxDef ? `${d.factory} % – ${maxDef.factory} %` : d.kind === "bool" ? onOff(d.factory) : d.kind === "choice" ? optionLabel(t, d, d.factory) : `${d.factory}${d.unit ? ` ${unitLabel(t, d.unit)}` : ""}`}
            {adminDefault !== null ? ` · ${tr(t, "admin.settings.adminDefault", "Admin default")}: ${maxDef ? `${adminDefault} % – ${maxAdminDefault ?? maxDef.factory} %` : d.kind === "bool" ? onOff(adminDefault) : d.kind === "choice" ? optionLabel(t, d, adminDefault) : adminDefault}` : ""}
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
          ) : d.kind === "choice" ? (
            <select name={d.key} defaultValue={value} className="input" aria-label={defLabel(t, d)}>
              {(d.options ?? []).map((o) => <option key={o} value={o}>{optionLabel(t, d, o)}</option>)}
            </select>
          ) : d.kind === "text" ? (
            <input name={d.key} defaultValue={value} maxLength={d.maxLen} className="input" aria-label={defLabel(t, d)} />
          ) : (
            <input name={d.key} defaultValue={value} inputMode="decimal" className="input" style={{ width: 110 }} aria-label={defLabel(t, d)} />
          )
        )}
      </div>
    );
  };

  return (
    <div className="stack">
      <p className="muted">{tr(t, "admin.settings.intro", "Each setting shows its factory default and the admin default you saved. \"Save as admin default\" keeps the current values as your defaults. \"Reset this tab\" returns the open tab to those defaults. Each tab is saved on its own, so save before you switch tabs.")}</p>
      {saved ? <div className="notice good" role="status">{saved === "reset" ? tr(t, "admin.settings.savedReset", "Reset done.") : tr(t, "admin.settings.saved", "Saved.")}</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}
      <form action={saveSettings} className="stack">
        <input type="hidden" name="tab" value={open.category} />
        <input type="hidden" name="section" value={open.slug} />
        {[activeGroup].map(({ group, defs }) => (
          <section key={group} className="panel">
            <h2>{groupLabel(t, group)}</h2>
            {group === LOTTERY_GAMES_GROUP ? (
              <LotteryGameSwitches
                defs={defs}
                values={Object.fromEntries(defs.map((d) => [d.key, valueOf(d)]))}
                adminDefaults={Object.fromEntries(defs.map((d) => [d.key, adminDefaultOf(d)]))}
              />
            ) : (
              <div className="stack">{defs.map(settingRow)}</div>
            )}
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
