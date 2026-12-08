import { Toggle } from "@/components/Toggle";
import { requirePermission } from "@/lib/auth/current";
import { getStoredSettings } from "@/lib/settings";
import { groupedDefs, HIDDEN_GROUPS } from "@/lib/settingsDefs";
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
                return (
                  <div key={d.key} className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div className="grow" style={{ minWidth: 220 }}>
                      <div><strong>{d.label}</strong> {d.note ? <span className="badge warn">{d.note}</span> : null}</div>
                      <div className="muted">{d.description}</div>
                      <div className="muted">
                        Factory default: {d.kind === "bool" ? (d.factory === "1" ? "on" : "off") : `${d.factory}${d.unit ? ` ${d.unit}` : ""}`}
                        {adminDefault !== null ? ` · Admin default: ${d.kind === "bool" ? (adminDefault === "1" ? "on" : "off") : adminDefault}` : ""}
                      </div>
                    </div>
                    {d.kind === "bool" ? (
                      <Toggle name={d.key} label={d.label} defaultChecked={value === "1"} />
                    ) : (
                      <input name={d.key} defaultValue={value} inputMode="decimal" className="input" style={{ width: 110 }} aria-label={d.label} />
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
