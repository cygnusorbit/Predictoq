import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/auth/roles";
import { listMenu } from "@/lib/site/menus";
import { MENU_ICONS, MENU_MAX, type MenuLocation, type MenuRow } from "@/lib/site/menuRules";
import { SHOW_TO } from "@/lib/site/showTo";
import { getT, type T } from "@/lib/t";
import { tr } from "@/lib/adminT";
import { menuItemAction, openAreaAction, seedMainAction } from "./actions";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

function showToLabel(t: T, v: string): string {
  return { all: tr(t, "admin.menus.show.all", "Everyone"), visitors: tr(t, "admin.menus.show.visitors", "Visitors only"), members: tr(t, "admin.menus.show.members", "Signed-in only"), team: tr(t, "admin.menus.show.team", "Team only") }[v] ?? v;
}
function iconLabel(t: T, v: string): string {
  return { home: tr(t, "admin.menus.icon.home", "Home"), chart: tr(t, "admin.menus.icon.chart", "Chart"), book: tr(t, "admin.menus.icon.book", "Book"), ticket: tr(t, "admin.menus.icon.ticket", "Ticket"), grid: tr(t, "admin.menus.icon.grid", "Dashboard"), none: tr(t, "admin.menus.icon.none", "No icon") }[v] ?? v;
}

/** One row of inputs: the same fields for an existing item (Save, Up, Down, Delete) and the Add row. */
function Fields({ t, location, row, form }: { t: T; location: MenuLocation; row?: MenuRow; form: string }) {
  const id = row ? `m${row.id}` : `new-${location}`;
  return (
    <>
      <td><input form={form} className="input" name="labelEn" defaultValue={row?.labelEn ?? ""} maxLength={60} required aria-label={tr(t, "admin.menus.col.labelEn", "Label (English)")} id={`${id}-en`} /></td>
      <td><input form={form} className="input" name="labelTh" defaultValue={row?.labelTh ?? ""} maxLength={60} aria-label={tr(t, "admin.menus.col.labelTh", "Label (Thai, optional)")} /></td>
      <td><input form={form} className="input" name="href" defaultValue={row?.href ?? "/"} maxLength={300} required aria-label={tr(t, "admin.menus.col.href", "Link")} /></td>
      {location === "main" ? (
        <td>
          <select form={form} className="input" name="icon" defaultValue={row?.icon ?? "none"} aria-label={tr(t, "admin.menus.col.icon", "Phone icon")}>
            {MENU_ICONS.map((v) => <option key={v} value={v}>{iconLabel(t, v)}</option>)}
          </select>
        </td>
      ) : null}
      <td>
        <select form={form} className="input" name="showTo" defaultValue={row?.showTo ?? "all"} aria-label={tr(t, "admin.menus.col.showTo", "Show to")}>
          {SHOW_TO.map((v) => <option key={v} value={v}>{showToLabel(t, v)}</option>)}
        </select>
      </td>
    </>
  );
}

function MenuTable({ t, location, rows, title, help }: { t: T; location: MenuLocation; rows: MenuRow[]; title: string; help: string }) {
  return (
    <section className="panel stack">
      <h2>{title}</h2>
      <p className="muted">{help}</p>
      <div className="tablewrap">
        <table className="table menutable">
          <thead>
            <tr>
              <th>{tr(t, "admin.menus.col.labelEn", "Label (English)")}</th>
              <th>{tr(t, "admin.menus.col.labelTh", "Label (Thai, optional)")}</th>
              <th>{tr(t, "admin.menus.col.href", "Link")}</th>
              {location === "main" ? <th>{tr(t, "admin.menus.col.icon", "Phone icon")}</th> : null}
              <th>{tr(t, "admin.menus.col.showTo", "Show to")}</th>
              <th aria-label={tr(t, "admin.menus.col.actions", "Actions")} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <Fields t={t} location={location} row={r} form={`f${r.id}`} />
                <td className="nowrap">
                  <input type="hidden" name="id" value={r.id} form={`f${r.id}`} />
                  <form id={`f${r.id}`} action={menuItemAction} className="menuform" />
                  <button type="submit" form={`f${r.id}`} name="op" value="save" className="btn">{tr(t, "admin.menus.save", "Save")}</button>{" "}
                  <button type="submit" form={`f${r.id}`} name="op" value="up" className="btn" disabled={i === 0} aria-label={tr(t, "admin.menus.up", "Move up")}>↑</button>{" "}
                  <button type="submit" form={`f${r.id}`} name="op" value="down" className="btn" disabled={i === rows.length - 1} aria-label={tr(t, "admin.menus.down", "Move down")}>↓</button>{" "}
                  <button type="submit" form={`f${r.id}`} name="op" value="delete" className="btn danger">{tr(t, "admin.menus.delete", "Delete")}</button>
                </td>
              </tr>
            ))}
            {rows.length < MENU_MAX ? (
              <tr>
                <Fields t={t} location={location} form={`add-${location}`} />
                <td className="nowrap">
                  <input type="hidden" name="location" value={location} form={`add-${location}`} />
                  <form id={`add-${location}`} action={menuItemAction} className="menuform" />
                  <button type="submit" form={`add-${location}`} name="op" value="add" className="btn primary">{tr(t, "admin.menus.add", "Add")}</button>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function MenusPage({ searchParams }: Props) {
  const user = await requirePermission("menus.edit");
  const [t, sp, main, footer] = await Promise.all([getT(), searchParams, listMenu("main"), listMenu("footer")]);
  const canPages = can(user.role, "pages.edit");
  return (
    <div className="stack">
      <h1>{tr(t, "admin.menus.title", "Menus")}</h1>
      {sp.saved ? <div className="notice good" role="status">{sp.saved}</div> : null}
      {sp.error ? <div className="notice bad" role="alert">{sp.error}</div> : null}
      {main.length === 0 ? (
        <section className="panel stack">
          <h2>{tr(t, "admin.menus.main", "Main menu")}</h2>
          <p className="muted">{tr(t, "admin.menus.builtIn", "The site shows the built-in menu: Home, Markets, Data Library and Lottery (Lottery only while its pages are on). Copy it here to change it.")}</p>
          <form action={seedMainAction}><button type="submit" className="btn primary">{tr(t, "admin.menus.seed", "Start from the built-in menu")}</button></form>
        </section>
      ) : (
        <MenuTable t={t} location="main" rows={main} title={tr(t, "admin.menus.main", "Main menu")} help={tr(t, "admin.menus.mainHelp", "Side menu on a computer, tab bar on a phone (the first four items, then Account or Sign in). Settings > General > Site > \"Main menu shows to\" still decides whether visitors see the menu at all. Lottery links hide while the Lottery pages are off.")} />
      )}
      <MenuTable t={t} location="footer" rows={footer} title={tr(t, "admin.menus.footer", "Footer menu")} help={tr(t, "admin.menus.footerHelp", "Links in a row at the bottom of every public page, above the disclaimer (which always stays).")} />
      {canPages ? (
        <section className="panel stack">
          <h2>{tr(t, "admin.menus.areas", "Header and footer areas")}</h2>
          <p className="muted">{tr(t, "admin.menus.areasHelp", "Build a strip shown on every public page with the page editor: the header area sits above the page, the footer area below it. Publish to show it; an empty area shows nothing.")}</p>
          <div className="row">
            <form action={openAreaAction}><input type="hidden" name="area" value="header" /><button type="submit" className="btn">{tr(t, "admin.menus.editHeader", "Edit the header area")}</button></form>
            <form action={openAreaAction}><input type="hidden" name="area" value="footer" /><button type="submit" className="btn">{tr(t, "admin.menus.editFooter", "Edit the footer area")}</button></form>
          </div>
        </section>
      ) : null}
    </div>
  );
}
