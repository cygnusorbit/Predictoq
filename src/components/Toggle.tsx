"use client";

import { useState } from "react";

type Props = {
  name: string;
  label: string;
  defaultChecked?: boolean;
  disabled?: boolean;
};

/** Toggle-Slide Button. Posts "1" or "0" under `name` when inside a form. */
export function Toggle({ name, label, defaultChecked = false, disabled = false }: Props) {
  const [on, setOn] = useState(defaultChecked);
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        className="toggle"
        onClick={() => setOn((v) => !v)}
      />
      <input type="hidden" name={name} value={on ? "1" : "0"} />
    </>
  );
}
