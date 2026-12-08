import { requirePermission } from "@/lib/auth/current";
import { getBrand, listAssets } from "@/lib/brand";
import { getSettingValues } from "@/lib/settings";
import { checkPrimary, DEFAULT_PRIMARY, type Mode } from "@/lib/theme";
import { removeBrand, saveTheme, uploadBrand, useVersion } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

export default async function ThemePage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { saved, error } = await searchParams;
  const [values, brand, logos, icons] = await Promise.all([getSettingValues(), getBrand(), listAssets("logo"), listAssets("icon")]);
  const mode: Mode = values["theme.mode"] === "light" ? "light" : "dark";
  const primary = values["theme.primary"] ?? DEFAULT_PRIMARY;
  const check = checkPrimary(primary, mode);
  const maxKb = values["theme.logoMaxKb"] ?? "200";

  return (
    <div className="stack">
      <h1>Theme</h1>
      <p className="muted">One set of tokens controls the whole look. Saving changes every public page. The logo must be your own, and must not be Binance's or imply a link with it.</p>
      {saved ? <div className="notice good" role="status">Saved.</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}

      <section className="panel">
        <h2>Brand and color</h2>
        <form action={saveTheme} className="stack" style={{ maxWidth: 420 }}>
          <div className="field">
            <label htmlFor="t-name">App name</label>
            <input id="t-name" name="theme.appName" defaultValue={values["theme.appName"]} maxLength={40} className="input" required />
          </div>
          <div className="field">
            <label htmlFor="t-primary">Primary color</label>
            <input id="t-primary" name="theme.primary" type="color" defaultValue={primary} className="input" style={{ padding: 0, height: 44 }} />
            <span className="muted">
              {check.ok ? `Button text contrast ${check.textRatio.toFixed(1)}:1, color against the ${mode} background ${check.uiRatio.toFixed(1)}:1. Minimums: 4.5 and 3.` : check.error}
            </span>
          </div>
          <div className="field">
            <label htmlFor="t-mode">Default color mode</label>
            <select id="t-mode" name="theme.mode" defaultValue={mode} className="input">
              <option value="dark">dark</option>
              <option value="light">light</option>
            </select>
          </div>
          <button type="submit" className="btn primary">Save theme</button>
        </form>
        <p className="muted" style={{ marginTop: "var(--sp-3)" }}>A color that would be hard to read is refused with the reason.</p>
      </section>

      {(["logo", "icon"] as const).map((kind) => {
        const list = kind === "logo" ? logos : icons;
        const activeId = kind === "logo" ? brand.logoId : brand.iconId;
        return (
          <section key={kind} className="panel stack">
            <h2>{kind === "logo" ? "Logo" : "Icon"}</h2>
            <p className="muted">
              {kind === "logo"
                ? `PNG or SVG, up to ${maxKb} KB, PNG sides 32 to 4096 pixels. SVG with scripts or outside links is refused. Until a logo is uploaded, the app name shows as text.`
                : `Square PNG, at least 64 pixels, up to ${maxKb} KB. Used as the browser tab icon.`}
            </p>
            <form action={uploadBrand} encType="multipart/form-data" className="row">
              <input type="hidden" name="kind" value={kind} />
              <input type="file" name="file" accept={kind === "logo" ? "image/png,image/svg+xml" : "image/png"} className="input" aria-label={`${kind} file`} required />
              <button type="submit" className="btn primary">Upload</button>
            </form>
            {list.length === 0 ? (
              <div className="empty">Nothing uploaded yet.</div>
            ) : (
              <div className="tablewrap">
                <table className="table">
                  <thead><tr><th>Preview</th><th>Uploaded (UTC)</th><th>By</th><th className="num">Size</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {list.map((a) => (
                      <tr key={a.id}>
                        <td><img src={`/brand/${kind}?id=${a.id}`} alt={`${kind} version ${a.id}`} height={32} style={{ maxWidth: 160, objectFit: "contain", background: "var(--bg)" }} /></td>
                        <td className="muted nowrap">{a.createdAt}</td>
                        <td className="muted">{a.createdBy}</td>
                        <td className="num">{Math.ceil(a.bytes / 1024)} KB</td>
                        <td>{a.id === activeId ? <span className="badge good">In use</span> : <span className="badge">Older</span>}</td>
                        <td>
                          {a.id === activeId ? null : (
                            <form action={useVersion}>
                              <input type="hidden" name="kind" value={kind} />
                              <input type="hidden" name="id" value={a.id} />
                              <button type="submit" className="btn">Use this version</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {activeId !== null ? (
              <form action={removeBrand}>
                <input type="hidden" name="kind" value={kind} />
                <button type="submit" className="btn danger">Stop using the {kind} (keeps old versions)</button>
              </form>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
