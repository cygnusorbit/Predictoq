import type { ReactNode } from "react";
import { safeHref } from "@/lib/builder/pageData";

/**
 * The Text widget's small formatting language, turned into React elements (never HTML, so nothing can inject markup):
 * a blank line starts a paragraph, lines starting with "- " make a list, **bold**, *italic* and [label](link).
 * Links follow safeHref (a path on this site, #anchor or https); anything else stays plain text.
 */
const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={n++}>{inline(m[1])}</strong>);
    else if (m[2] !== undefined) out.push(<em key={n++}>{inline(m[2])}</em>);
    else {
      const href = safeHref(m[4]);
      out.push(href ? <a key={n++} href={href} {...(href.startsWith("https://") ? { rel: "noopener noreferrer" } : {})}>{m[3]}</a> : m[0]);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function renderMarkup(text: string): ReactNode[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.replace(/^\n+|\n+$/g, ""))
    .filter((block) => block.trim() !== "")
    .map((block, i) => {
      const lines = block.split("\n");
      if (lines.every((l) => /^\s*-\s+/.test(l))) {
        return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*-\s+/, ""))}</li>)}</ul>;
      }
      return <p key={i}>{inline(block)}</p>;
    });
}
