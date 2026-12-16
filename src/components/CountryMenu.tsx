"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import type { CountrySlug } from "@/lib/lottery/countries";
import { HOME_COUNTRY_COOKIE } from "@/lib/lottery/homeCountry";

type Option = { slug: CountrySlug; label: string; href: string };
type Props = { label: string; options: Option[]; value: CountrySlug };

/** Remembers the choice for a year in a plain functional cookie, so the home page opens on it next time. Never throws. */
function rememberCountry(slug: CountrySlug): void {
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${HOME_COUNTRY_COOKIE}=${slug}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  } catch {
    // cookies are blocked: the choice still works through the address
  }
}

/**
 * Country menu: one joined bar showing the chosen country, with the list of countries under it.
 * Every country is a plain link (/?country=th), so the choice can be shared and works in every browser.
 * Without JavaScript the bar is replaced by a row of links.
 */
export function CountryMenu({ label, options, value }: Props) {
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.slug === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="drawpicker countrymenu">
      <span className="drawpicker-label">{label}</span>
      <div className="combo" ref={root}>
        <div className="drawpicker-bar">
          <button
            ref={trigger}
            type="button"
            className="combo-trigger"
            aria-expanded={open}
            aria-controls={listId}
            aria-label={`${label}: ${current?.label ?? ""}`}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="combo-value">
              {current ? (
                <>
                  <CountryFlag country={current.slug} />
                  {current.label}
                </>
              ) : null}
            </span>
          </button>
        </div>
        {open ? (
          <div className="combo-panel">
            <ul className="combo-list" id={listId}>
              {options.map((o) => (
                <li key={o.slug}>
                  <Link className="combo-item" href={o.href} prefetch={false} aria-current={o.slug === value ? "true" : undefined} onClick={() => {
                      rememberCountry(o.slug);
                      setOpen(false);
                    }}>
                    <CountryFlag country={o.slug} />
                    {o.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <noscript>
        <nav className="tabs" aria-label={label}>
          {options.map((o) => (
            <Link key={o.slug} href={o.href} aria-current={o.slug === value ? "page" : undefined}>
              {o.label}
            </Link>
          ))}
        </nav>
      </noscript>
    </div>
  );
}
