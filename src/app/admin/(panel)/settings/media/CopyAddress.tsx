"use client";

import { useState } from "react";

/** Copies a picture's address. Clipboard access can be refused; then the address is selected for copying by hand. */
export function CopyAddress({ path, label, done }: { path: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      const code = e.currentTarget.parentElement?.querySelector("code");
      if (code) window.getSelection()?.selectAllChildren(code);
    }
  };
  return (
    <span className="row">
      <code>{path}</code>
      <button type="button" className="btn" onClick={copy} aria-live="polite">{copied ? done : label}</button>
    </span>
  );
}
