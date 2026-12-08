import { Toggle } from "@/components/Toggle";
import { requirePermission } from "@/lib/auth/current";
import { getStoredSettings } from "@/lib/settings";
import { findDef, groupedDefs, HIDDEN_GROUPS } from "@/lib/settingsDefs";
import { saveSettings } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

export default async function SettingsPage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { saved, error } = await searchParams;
  const stored = await getStoredSettings();
  return (
    <div className="stack">
      <h1>Settings</h1>
      <p className="muted">Each setting shows its factory default and the admin default you saved. "Save as admin default" keeps the current values as your defaults. "Reset" returns to those defaults.</p>
      {saved ? <div className="notice good" role="status">{saved === "reset" ? "Reset done." : "Saved."}</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}
      <form action={saveSettings} className="stack">
        {groupedDefs(HIDDEN_GROUPS).map(({ group, defs }) => (
          <section key={group} className="panel">
            <h2>{group}</h2>
            <div className="stack">
              {defs.map((d) => {
                const row = stored.get(d.key);
                const value = row?.value ?? d.factory;
                const adminDefault = row?.adminDefault ?? null;
                // Minimum + maximum accuracy are one range row: the maximum has no row of its own.
                if (d.key === "alerts.maxAccuracy") return null;
                const maxDef = d.key === "alerts.threshold" ? findDef("alerts.maxAccuracy") : undefined;
                const maxRow = maxDef ? stored.get(maxDef.key) : undefined;
                const maxValue = maxRow?.value ?? maxDef?.factory ?? "";
                const maxAdminDefault = maxRow?.adminDefault ?? null;
                const title = maxDef ? "Accuracy range" : d.label;
                const description = maxDef
                  ? "An alert is considered only when a pattern's past accuracy is inside this range. Use 100 as the upper value for no upper limit."
                  : d.description;
                return (
                  <div key={d.key} className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div className="grow" style={{ minWidth: 220 }}>
                      <div><strong>{title}</strong> {d.note ? <span className="badge warn">{d.note}</span> : null}</div>
                      <div className="muted">{description}</div>
                      <div className="muted">
                        Factory default: {maxDef ? `${d.factory} % to ${maxDef.factory} %` : d.kind === "bool" ? (d.factory === "1" ? "on" : "off") : `${d.factory}${d.unit ? ` ${d.unit}` : ""}`}
                        {adminDefault !== null ? ` · Admin default: ${maxDef ? `${adminDefault} % to ${maxAdminDefault ?? maxDef.factory} %` : d.kind === "bool" ? (adminDefault === "1" ? "on" : "off") : adminDefault}` : ""}
                      </div>
                    </div>
                    {d.kind === "bool" ? (
                      <Toggle name={d.key} label={d.label} defaultChecked={value === "1"} />
                    ) : (
                      maxDef ? (
                        <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <span className="muted">From</span>
                          <input name={d.key} defaultValue={value} inputMode="decimal" className="input" style={{ width: 80 }} aria-label="Accuracy from" />
                          <span>%</span>
                          <span className="muted">to</span>
                          <input name={maxDef.key} defaultValue={maxValue} inputMode="decimal" className="input" style={{ width: 80 }} aria-label="Accuracy to" />
                          <span>%</span>
                        </div>
                      ) : (
                        <input name={d.key} defaultValue={value} inputMode="decimal" className="input" style={{ width: 110 }} aria-label={d.label} />
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <div className="row">
          <button type="submit" name="intent" value="save" className="btn primary">Save</button>
          <button type="submit" name="intent" value="default" className="btn">Save as admin default</button>
          <button type="submit" name="intent" value="reset" className="btn danger">Reset to defaults</button>
        </div>
      </form>
    </div>
  );
}
