"use client";

import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { colorIssues, deriveHover, textOn, type ColorSet, type ColorToken, type Mode } from "@/lib/theme";

type Props = {
  appName: string;
  mode: Mode;
  primary: string;
  primaryDefault: string;
  tokens: ColorToken[];
  groups: readonly string[];
  initial: Record<Mode, ColorSet>;
  /** True while the primary-button hover color has not been set by hand, so it follows the primary color. */
  autoHover: boolean;
  action: (formData: FormData) => Promise<void>;
  /** The style guide, drawn once and shown in the chosen mode with the colors being edited. */
  guide: ReactNode;
  labels: ThemeLabels;
  /** Display text for each color group and token, in the admin's language. Ids stay English. */
  groupText: Record<string, string>;
  tokenText: Record<string, { label: string; help: string }>;
};

const MODES: Mode[] = ["dark", "light"];

export type ThemeLabels = {
  brandAndColors: string; appName: string; defaultMode: string; dark: string; light: string;
  colorCol: string; darkCol: string; lightCol: string; primaryColor: string; primaryHelp: string;
  cellPicker: string; cellCode: string; cellSuffix: string; resetAria: string; resetTitle: string;
  issuesTitle: string; readable: string; resetNote: string; resetAll: string; save: string;
  styleGuide: string; previewMode: string; guideIntro: string;
};

const fmt = (text: string, vars: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

type CellProps = { name: string; label: string; value: string; fallback: string; onChange: (v: string) => void; labels: ThemeLabels };

const HEX = /^#[0-9a-f]{6}$/i;

/** Keeps only what a color code can hold: one leading #, then up to 6 hex digits. */
function guardHex(raw: string): string {
  const digits = raw.replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
  return `#${digits}`;
}

function ColorCell({ name, label, value, fallback, onChange, labels }: CellProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const type = (raw: string) => {
    const next = guardHex(raw);
    setDraft(next);
    if (HEX.test(next)) onChange(next.toLowerCase());
  };
  return (
    <div className="colorcell">
      <input type="color" name={name} value={value} aria-label={fmt(labels.cellPicker, { label })} className="colorinput" onChange={(e) => onChange(e.target.value.toLowerCase())} />
      <input
        type="text"
        value={draft}
        aria-label={fmt(labels.cellCode, { label })}
        className="colorcode"
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        onChange={(e) => type(e.target.value)}
        onBlur={() => setDraft(value)}
      />
      <button type="button" className="coloreset" aria-label={fmt(labels.resetAria, { label })} title={labels.resetTitle} disabled={value === fallback} onClick={() => onChange(fallback)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v5h5" />
        </svg>
      </button>
    </div>
  );
}

/** Color table with a live style guide. Nothing is saved until Save theme is pressed. */
export function ThemeEditor({ appName, mode, primary: primaryNow, primaryDefault, tokens, groups, initial, autoHover, action, guide, labels, groupText, tokenText }: Props) {
  const [colors, setColors] = useState<Record<Mode, ColorSet>>(initial);
  const [primary, setPrimary] = useState(primaryNow);
  const [previewMode, setPreviewMode] = useState<Mode>(mode);
  const [follow, setFollow] = useState(autoHover);
  const changePrimary = (value: string) => {
    setPrimary(value);
    if (follow && /^#[0-9a-f]{6}$/i.test(value)) {
      setColors((c) => ({ dark: { ...c.dark, primaryHover: deriveHover(value, "dark") }, light: { ...c.light, primaryHover: deriveHover(value, "light") } }));
    }
  };

  const issues = useMemo(() => MODES.flatMap((m) => colorIssues(m, colors[m], primary)), [colors, primary]);
  const setColor = (m: Mode, name: string, value: string) => {
    if (name === "primaryHover") setFollow(false);
    setColors((c) => ({ ...c, [m]: { ...c[m], [name]: value } }));
  };
  const resetAll = () => {
    setFollow(true);
    setPrimary(primaryDefault);
    setColors({
      dark: Object.fromEntries(tokens.map((t) => [t.name, t.dark])),
      light: Object.fromEntries(tokens.map((t) => [t.name, t.light])),
    });
  };

  const vars: Record<string, string> = { "--brand-primary": primary, "--brand-primary-text": textOn(primary).css };
  for (const t of tokens) {
    const value = colors[previewMode][t.name] ?? t[previewMode];
    vars[t.cssVar] = value;
    if (t.name === "secondary") vars["--brand-secondary-text"] = textOn(value).css;
    if (t.name === "primaryHover") vars["--brand-primary-hover-text"] = textOn(value).css;
  }

  return (
    <div className="themegrid">
      <section className="panel themecolors">
        <h3>{labels.brandAndColors}</h3>
        <form action={action} className="stack">
          <div className="row">
            <div className="field" style={{ minWidth: 220 }}>
              <label htmlFor="t-name">{labels.appName}</label>
              <input id="t-name" name="theme.appName" defaultValue={appName} maxLength={40} className="input" required />
            </div>
            <div className="field">
              <label htmlFor="t-mode">{labels.defaultMode}</label>
              <select id="t-mode" name="theme.mode" defaultValue={mode} className="input">
                <option value="dark">{labels.dark}</option>
                <option value="light">{labels.light}</option>
              </select>
            </div>
          </div>

          <div className="tablewrap">
            <table className="table colortable">
              <thead>
                <tr><th>{labels.colorCol}</th><th>{labels.darkCol}</th><th>{labels.lightCol}</th></tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g}>
                    <tr className="grouprow"><th colSpan={3}>{groupText[g] ?? g}</th></tr>
                    {g === "Brand" ? (
                      <tr>
                        <td><strong>{labels.primaryColor}</strong><div className="muted">{labels.primaryHelp}</div></td>
                        <td colSpan={2}>
                          <ColorCell name="theme.primary" label={labels.primaryColor} value={primary} fallback={primaryDefault} onChange={changePrimary} labels={labels} />
                        </td>
                      </tr>
                    ) : null}
                    {tokens.filter((t) => t.group === g).map((t) => (
                      <tr key={t.name}>
                        <td><strong>{tokenText[t.name]?.label ?? t.label}</strong><div className="muted">{tokenText[t.name]?.help ?? t.help}</div></td>
                        {MODES.map((m) => (
                          <td key={m}>
                            <ColorCell name={`theme.${m}.${t.name}`} label={fmt(labels.cellSuffix, { label: tokenText[t.name]?.label ?? t.label, mode: m === "dark" ? labels.dark : labels.light })} value={colors[m][t.name] ?? t[m]} fallback={t[m]} onChange={(v) => setColor(m, t.name, v)} labels={labels} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {issues.length > 0 ? (
            <div className="notice bad" role="alert">
              <strong>{labels.issuesTitle}</strong>
              <ul>{issues.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          ) : (
            <div className="notice good">{labels.readable}</div>
          )}

          <div className="row">
            <span className="muted">{labels.resetNote}</span>
            <span className="grow" />
            <button type="button" className="btn" onClick={resetAll}>{labels.resetAll}</button>
            <button type="submit" className="btn primary" disabled={issues.length > 0}>{labels.save}</button>
          </div>
        </form>
      </section>

      <section className="panel stack themeguide">
        <div className="row">
          <h3>{labels.styleGuide}</h3>
          <span className="grow" />
          <div className="row" role="group" aria-label={labels.previewMode}>
            {MODES.map((m) => (
              <button key={m} type="button" className={previewMode === m ? "btn primary" : "btn"} aria-pressed={previewMode === m} onClick={() => setPreviewMode(m)}>
                {m === "dark" ? labels.dark : labels.light}
              </button>
            ))}
          </div>
        </div>
        <p className="muted">{labels.guideIntro}</p>
        <div className="themepreview" data-theme={previewMode} style={vars as CSSProperties}>
          {guide}
        </div>
      </section>
    </div>
  );
}
