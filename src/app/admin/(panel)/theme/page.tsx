import { requirePermission } from "@/lib/auth/current";
import { getBrand, listAssets } from "@/lib/brand";
import { getSettingValues } from "@/lib/settings";
import { StyleGuide } from "@/components/StyleGuide";
import { ThemeEditor } from "@/components/ThemeEditor";
import { colorKey, COLOR_GROUPS, COLOR_TOKENS, DEFAULT_PRIMARY, defaultColors, deriveHover, type ColorSet, type Mode } from "@/lib/theme";
import { removeBrand, saveTheme, uploadBrand, useVersion } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

export default async function ThemePage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { saved, error } = await searchParams;
  const [values, brand, logos, icons] = await Promise.all([getSettingValues(), getBrand(), listAssets("logo"), listAssets("icon")]);
  const mode: Mode = values["theme.mode"] === "light" ? "light" : "dark";
  const primary = values["theme.primary"] ?? DEFAULT_PRIMARY;
  const initial: Record<Mode, ColorSet> = { dark: defaultColors("dark"), light: defaultColors("light") };
  for (const m of ["dark", "light"] as const) for (const c of COLOR_TOKENS) initial[m][c.name] = values[colorKey(m, c.name)] ?? c[m];
  // Primary-button hover follows the saved primary unless it was set by hand in either mode.
  const hoverToken = COLOR_TOKENS.find((c) => c.name === "primaryHover");
  const autoHover = hoverToken !== undefined && (["dark", "light"] as const).every((m) => values[colorKey(m, "primaryHover")] === hoverToken[m]);
  if (autoHover && brand.primary !== null) for (const m of ["dark", "light"] as const) initial[m].primaryHover = deriveHover(primary, m);
  const maxKb = values["theme.logoMaxKb"] ?? "200";

  return (
    <div className="stack">
      <h1>Theme</h1>
      <p className="muted">One set of tokens controls the whole look. Saving changes every public page. The logo must be your own, and must not be Binance's or imply a link with it.</p>
      {saved ? <div className="notice good" role="status">Saved.</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}

      <div className="halfgrid">
      {(["logo", "icon"] as const).map((kind) => {
        const activeId = kind === "logo" ? brand.logoId : brand.iconId;
        const older = (kind === "logo" ? logos : icons).filter((a) => a.id !== activeId);
        return (
          <section key={kind} className="panel stack">
            <h2>{kind === "logo" ? "Logo" : "Icon"}</h2>
            <div className="brandrow">
              <div className="brandpreview" aria-label={`Current ${kind}`}>
                {activeId !== null ? (
                  <img src={`/brand/${kind}?id=${activeId}`} alt={`Current ${kind}`} />
                ) : (
                  <svg className="brandghost" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <circle cx="9" cy="10" r="1.75" />
                    <path d="m21 16-5-5-8 9" />
                  </svg>
                )}
              </div>
              <div className="stack">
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
                {activeId !== null ? (
                  <form action={removeBrand}>
                    <input type="hidden" name="kind" value={kind} />
                    <button type="submit" className="btn danger">Stop using the {kind} (keeps old versions)</button>
                  </form>
                ) : null}
                {older.length > 0 ? (
                  <details className="versions">
                    <summary>Earlier versions ({older.length})</summary>
                    <ul className="versionlist">
                      {older.map((a) => (
                        <li key={a.id}>
                          <span className="versionthumb"><img src={`/brand/${kind}?id=${a.id}`} alt={`${kind} version ${a.id}`} /></span>
                          <span className="muted grow">{a.createdAt} · {a.createdBy}</span>
                          <form action={useVersion}>
                            <input type="hidden" name="kind" value={kind} />
                            <input type="hidden" name="id" value={a.id} />
                            <button type="submit" className="btn">Use this version</button>
                          </form>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            </div>
          </section>
        );
      })}
      </div>

      <ThemeEditor
        appName={values["theme.appName"] ?? "Predictoq"}
        mode={mode}
        primary={primary}
        primaryDefault={DEFAULT_PRIMARY}
        tokens={COLOR_TOKENS}
        groups={COLOR_GROUPS}
        initial={initial}
        autoHover={autoHover}
        action={saveTheme}
        guide={<StyleGuide />}
      />
    </div>
  );
}
