import { requirePermission } from "@/lib/auth/current";
import { getBrand, listAssets } from "@/lib/brand";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { StyleGuide } from "@/components/StyleGuide";
import { ThemeEditor } from "@/components/ThemeEditor";
import { colorKey, COLOR_GROUPS, COLOR_TOKENS, DEFAULT_PRIMARY, defaultColors, deriveHover, type ColorSet, type Mode } from "@/lib/theme";
import { removeBrand, saveTheme, uploadBrand, useVersion } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

export default async function ThemePage({ searchParams }: Props) {
  await requirePermission("settings.edit");
  const { saved, error } = await searchParams;
  const t = await getT();
  const x = (key: string, fallback: string, vars?: Record<string, string | number>) => tr(t, `admin.theme.${key}`, fallback, vars);
  const labels = {
    brandAndColors: x("brandAndColors", "Brand and colors"),
    appName: x("appName", "App name"),
    defaultMode: x("defaultMode", "Default color mode"),
    dark: x("dark", "dark"),
    light: x("light", "light"),
    colorCol: x("colorCol", "Color"),
    darkCol: x("darkCol", "Dark"),
    lightCol: x("lightCol", "Light"),
    primaryColor: x("primaryColor", "Primary color"),
    primaryHelp: x("primaryHelp", "Buttons, active tabs and the toggle. One value for both modes."),
    cellPicker: x("cellPicker", "{label}, picker"),
    cellCode: x("cellCode", "{label}, color code"),
    cellSuffix: x("cellSuffix", "{label}, {mode}"),
    resetAria: x("resetAria", "Reset {label} to default"),
    resetTitle: x("resetTitle", "Reset to default"),
    issuesTitle: x("issuesTitle", "These colors are hard to read, so Save is off:"),
    readable: x("readable", "Text, status colors and the primary color are readable in both modes."),
    resetNote: x("resetNote", "Reset only changes the fields here. Press Save theme to keep it."),
    resetAll: x("resetAll", "Reset all colors to default"),
    save: x("save", "Save theme"),
    styleGuide: x("styleGuide", "Style guide"),
    previewMode: x("previewMode", "Preview mode"),
    guideIntro: x("guideIntro", "Every element, built from theme tokens only. It shows the colors above as you change them, before anything is saved. Add a new element here first, then use it in pages."),
  };
  const groupText = Object.fromEntries(COLOR_GROUPS.map((g) => [g, x(`group.${g}`, g)]));
  const tokenText = Object.fromEntries(COLOR_TOKENS.map((c) => [c.name, { label: x(`token.${c.name}.label`, c.label), help: x(`token.${c.name}.help`, c.help) }]));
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
      <h2>{x("title", "Theme")}</h2>
      <p className="muted">{x("intro", "One set of tokens controls the whole look. Saving changes every public page. The logo must be your own, and must not be Binance's or imply a link with it.")}</p>
      {saved ? <div className="notice good" role="status">{x("saved", "Saved.")}</div> : null}
      {error ? <div className="notice bad" role="alert">{error}</div> : null}

      <div className="halfgrid">
      {(["logo", "icon"] as const).map((kind) => {
        const activeId = kind === "logo" ? brand.logoId : brand.iconId;
        const older = (kind === "logo" ? logos : icons).filter((a) => a.id !== activeId);
        const kindName = x(`kind.${kind}`, kind);
        return (
          <section key={kind} className="panel stack">
            <h3>{x(`heading.${kind}`, kind === "logo" ? "Logo" : "Icon")}</h3>
            <div className="brandrow">
              <div className="brandpreview" aria-label={x("currentAlt", "Current {kind}", { kind: kindName })}>
                {activeId !== null ? (
                  <img src={`/brand/${kind}?id=${activeId}`} alt={x("currentAlt", "Current {kind}", { kind: kindName })} />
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
                    ? x("logoHelp", "PNG or SVG, up to {kb} KB, PNG sides 32 to 4096 pixels. SVG with scripts or outside links is refused. Until a logo is uploaded, the app name shows as text.", { kb: maxKb })
                    : x("iconHelp", "Square PNG, at least 64 pixels, up to {kb} KB. Used as the browser tab icon.", { kb: maxKb })}
                </p>
                <form action={uploadBrand} encType="multipart/form-data" className="row">
                  <input type="hidden" name="kind" value={kind} />
                  <input type="file" name="file" accept={kind === "logo" ? "image/png,image/svg+xml" : "image/png"} className="input" aria-label={x("fileLabel", "{kind} file", { kind: kindName })} required />
                  <button type="submit" className="btn primary">{x("upload", "Upload")}</button>
                </form>
                {activeId !== null ? (
                  <form action={removeBrand}>
                    <input type="hidden" name="kind" value={kind} />
                    <button type="submit" className="btn danger">{x("stopUsing", "Stop using the {kind} (keeps old versions)", { kind: kindName })}</button>
                  </form>
                ) : null}
                {older.length > 0 ? (
                  <details className="versions">
                    <summary>{x("earlier", "Earlier versions ({n})", { n: older.length })}</summary>
                    <ul className="versionlist">
                      {older.map((a) => (
                        <li key={a.id}>
                          <span className="versionthumb"><img src={`/brand/${kind}?id=${a.id}`} alt={x("versionAlt", "{kind} version {id}", { kind: kindName, id: a.id })} /></span>
                          <span className="muted grow">{a.createdAt} · {a.createdBy}</span>
                          <form action={useVersion}>
                            <input type="hidden" name="kind" value={kind} />
                            <input type="hidden" name="id" value={a.id} />
                            <button type="submit" className="btn">{x("useVersion", "Use this version")}</button>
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
        labels={labels}
        groupText={groupText}
        tokenText={tokenText}
      />
    </div>
  );
}
