"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

type Option = { key: string; label: string; href: string };
type Step = { href: string; label: string } | null;
type Props = {
  action: string;
  label: string;
  options: Option[];
  value: string;
  older: Step;
  newer: Step;
  go: string;
  find: { placeholder: string; searchAll: string; value: string; error: string | null };
};
type Item = { id: string; label: string; href: string; selected: boolean };

/**
 * Draw picker: older / newer buttons around a dropdown. The search field sits at the top of the dropdown.
 * Typing narrows the listed draws; the last row searches every draw by number or date.
 * Without JavaScript the dropdown is replaced by a plain search box.
 */
export function DrawSelect({ action, label, options, value, older, newer, go, find }: Props) {
  const router = useRouter();
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const text = query.trim();
  const needle = text.toLowerCase();
  const items: Item[] = options
    .filter((o) => o.label.toLowerCase().includes(needle))
    .map((o) => ({ id: o.key, label: o.label, href: o.href, selected: o.key === value }));
  if (text !== "") items.push({ id: "search-all", label: `${find.searchAll} \u201c${text}\u201d`, href: `${action}?find=${encodeURIComponent(text)}`, selected: false });
  const current = options.find((o) => o.key === value)?.label ?? value;

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    root.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    setQuery("");
    if (refocus) trigger.current?.focus();
  };
  const openList = () => {
    setActive(Math.max(0, options.findIndex((o) => o.key === value)));
    setOpen(true);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[active] ?? items[0];
      if (item) {
        router.push(item.href);
        close(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    }
  };

  return (
    <div className="drawpicker">
      <span className="drawpicker-label">{label}</span>
      <div className="combo" ref={root}>
        <div className="drawpicker-bar">
          {older ? <Link className="drawpicker-step" href={older.href} aria-label={older.label} rel="prev">‹</Link> : <span className="drawpicker-step off" aria-hidden="true">‹</span>}
          <button
            ref={trigger}
            type="button"
            className="combo-trigger"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listId}
            aria-label={`${label}: ${current}`}
            onClick={() => (open ? close(false) : openList())}
          >
            <span className="combo-value">{current}</span>
          </button>
          {newer ? <Link className="drawpicker-step" href={newer.href} aria-label={newer.label} rel="next">›</Link> : <span className="drawpicker-step off" aria-hidden="true">›</span>}
        </div>
        {open ? (
          <div className="combo-panel">
            <input
              ref={input}
              className="combo-search"
              type="search"
              value={query}
              placeholder={find.placeholder}
              autoComplete="off"
              inputMode="search"
              aria-label={find.placeholder}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
            />
            <ul className="combo-list" id={listId}>
              {items.map((it, i) => (
                <li key={it.id}>
                  <Link
                    className={`combo-item${i === active ? " active" : ""}${it.id === "search-all" ? " all" : ""}`}
                    href={it.href}
                    prefetch={false}
                    aria-current={it.selected ? "true" : undefined}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => close(false)}
                  >
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {find.error ? <p className="drawfind-error" role="alert">{find.error}</p> : null}
      <noscript>
        <form className="drawfind-row" method="get" action={action} role="search">
          <input className="combo-search" type="search" name="find" defaultValue={find.value} placeholder={find.placeholder} aria-label={find.placeholder} />
          <button className="btn" type="submit">{go}</button>
        </form>
      </noscript>
    </div>
  );
}
