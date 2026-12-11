import { Sparkline } from "@/components/Sparkline";
import { SourceIcon } from "@/components/SourceIcon";
import { Toggle } from "@/components/Toggle";
import { COLOR_TOKENS } from "@/lib/theme";
import { getT } from "@/lib/t";
import { tr } from "@/lib/adminT";

const SWATCHES = ["--brand-primary", ...COLOR_TOKENS.map((c) => c.cssVar)];

const DEMO_UP = [3, 4, 3.6, 4.2, 4.8, 5.1, 5.0, 5.6];
const DEMO_DOWN = [6, 5.5, 5.7, 5.0, 4.6, 4.7, 4.1, 3.9];

/** Every element built from theme tokens only. Lives inside Settings > General > Theme, where colors are edited. */
export async function StyleGuide() {
  const t = await getT();
  return (
    <div className="stack">
      <section className="panel">
        <h2>{tr(t, "admin.theme.guide.colors", "Colors")}</h2>
        <div className="swatchgrid">
          {SWATCHES.map((v) => (
            <div key={v}>
              <div style={{ height: 40, background: `var(${v})`, border: "var(--border-width) solid var(--border)", borderRadius: "var(--radius)" }} />
              <div className="muted" style={{ fontSize: "var(--fs-xs, 11px)", whiteSpace: "nowrap" }}>{v}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel stack">
        <h2>Text</h2>
        <h1>Heading 1</h1>
        <h2>Heading 2</h2>
        <h3>Heading 3</h3>
        <p>Body text. Numbers use tabular figures: <span className="num">1,234.56</span> <span className="num">9,876.54</span></p>
        <p className="muted">Muted text for labels and notes.</p>
      </section>

      <section className="panel stack">
        <h2>Buttons and fields</h2>
        <div className="row">
          <button type="button" className="btn primary">Primary</button>
          <button type="button" className="btn">Default</button>
          <button type="button" className="btn danger">Danger</button>
          <button type="button" className="btn" disabled>Disabled</button>
        </div>
        <div className="row">
          <div className="field"><label htmlFor="sg-text">Text field</label><input id="sg-text" className="input" placeholder="Type here" /></div>
          <div className="field"><label htmlFor="sg-select">Select</label>
            <select id="sg-select" className="input"><option>Option one</option><option>Option two</option></select>
          </div>
        </div>
      </section>

      <section className="panel stack">
        <h2>Toggle-Slide Button</h2>
        <div className="row"><Toggle name="sg-off" label="Off example" /> <span>Off</span></div>
        <div className="row"><Toggle name="sg-on" label="On example" defaultChecked /> <span>On</span></div>
        <div className="row"><Toggle name="sg-dis" label="Disabled example" disabled /> <span>Disabled</span></div>
      </section>

      <section className="panel stack">
        <h2>Moves, badges and notices</h2>
        <div className="row">
          <span className="up">▲ +1.23%</span>
          <span className="down">▼ -0.84%</span>
          <span className="muted">0.00%</span>
          <span className="badge">Neutral</span>
          <span className="badge good">Good</span>
          <span className="badge warn">Watch</span>
          <span className="badge bad">Problem</span>
        </div>
        <div className="notice">Information notice.</div>
        <div className="notice good">Saved.</div>
        <div className="notice bad">Something needs attention.</div>
        <p className="disclaimer">{t("app.disclaimer")}</p>
      </section>

      <section className="panel stack">
        <h2>Source icon and sparklines</h2>
        <div className="row">
          <span className="num">3.42</span>
          <SourceIcon sourceName="EIA" pageUrl="https://www.eia.gov/" schedule="Weekdays" latestDate="2026-12-08" />
          <Sparkline values={DEMO_UP} />
          <Sparkline values={DEMO_DOWN} />
        </div>
      </section>

      <section className="panel stack">
        <h2>Tabs and table</h2>
        <nav className="tabs"><a href="#" aria-current="page">Active</a><a href="#">Other</a><a href="#">Another</a></nav>
        <div className="tablewrap">
          <table className="table">
            <thead><tr><th>Name</th><th className="num">Last</th><th className="num">Change</th></tr></thead>
            <tbody>
              <tr><td>Example up</td><td className="num">78.40</td><td className="num up">▲ +0.90%</td></tr>
              <tr><td>Example down</td><td className="num">3.12</td><td className="num down">▼ -1.40%</td></tr>
            </tbody>
          </table>
        </div>
        <div className="empty">Empty state: nothing to show yet.</div>
      </section>
    </div>
  );
}
