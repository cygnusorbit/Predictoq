"use client";

import { useState } from "react";
import { checkSlug, cleanTitle, slugFromTitle, SLUG_MAX, TITLE_MAX } from "@/lib/builder/slug";
import { createPageAction } from "./actions";

type Props = {
  initialTitle: string;
  initialSlug: string;
  serverError: string | null;
  copyOptions: { id: number; title: string }[];
  text: Record<"title" | "address" | "addressHelp" | "startFrom" | "blank" | "copyOf" | "create" | "cancel" | "empty" | "format" | "tooLong" | "reserved" | "titleError", string>;
  kind?: "page" | "post" | "section";
};

/** New page form. The address follows the title until it is typed in by hand; the server checks everything again. */
export function NewPageForm({ initialTitle, initialSlug, serverError, copyOptions, text, kind = "page" }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [slug, setSlug] = useState(initialSlug || slugFromTitle(initialTitle));
  const [touched, setTouched] = useState(initialSlug !== "");
  const check = checkSlug(slug);
  const titleOk = cleanTitle(title) !== null;
  const slugError = slug === "" ? null : !check.ok ? text[check.code].replace("{slug}", slug) : null;
  return (
    <form action={createPageAction} className="panel stack">
      <input type="hidden" name="kind" value={kind} />
      <div className="field">
        <label htmlFor="np-title">{text.title}</label>
        <input
          id="np-title"
          name="title"
          className="input"
          required
          maxLength={TITLE_MAX}
          value={title}
          autoFocus
          onChange={(e) => {
            setTitle(e.target.value);
            if (!touched) setSlug(slugFromTitle(e.target.value));
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="np-slug">{text.address}</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <span className="muted nowrap">/</span>
          <input
            id="np-slug"
            name="slug"
            className="input grow"
            required
            maxLength={SLUG_MAX}
            value={slug}
            aria-invalid={slugError !== null}
            aria-describedby="np-slug-help"
            onChange={(e) => {
              setTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </div>
        <span id="np-slug-help" className="muted" style={{ fontSize: "var(--fs-xs)" }}>{text.addressHelp}</span>
      </div>
      {slugError ? <div className="notice bad" role="alert">{slugError}</div> : null}
      {serverError ? <div className="notice bad" role="alert">{serverError}</div> : null}
      <div className="field">
        <label htmlFor="np-copy">{text.startFrom}</label>
        <select id="np-copy" name="copyFrom" className="input" defaultValue="0">
          <option value="0">{text.blank}</option>
          {copyOptions.map((o) => (
            <option key={o.id} value={o.id}>{text.copyOf.replace("{title}", o.title)}</option>
          ))}
        </select>
      </div>
      <div className="row">
        <button type="submit" className="btn primary" disabled={!check.ok || !titleOk}>{text.create}</button>
        <a href={kind === "post" ? "/admin/settings/posts" : kind === "section" ? "/admin/settings/sections" : "/admin/settings/pages"} className="btn">{text.cancel}</a>
      </div>
    </form>
  );
}
