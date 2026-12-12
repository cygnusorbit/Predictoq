"use client";

import { useState } from "react";

type Props = {
  name: string;
  label: string;
  defaultChecked?: boolean;
  disabled?: boolean;
  /** Called with the new state after each click (for switches that act at once instead of waiting for a form). */
  onChange?: (on: boolean) => void;
};

/** Toggle-Slide Button. Posts "1" or "0" under `name` when inside a form. */
export function Toggle({ name, label, defaultChecked = false, disabled = false, onChange }: Props) {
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
        onClick={() => {
          const next = !on;
          setOn(next);
          onChange?.(next);
        }}
      />
      <input type="hidden" name={name} value={on ? "1" : "0"} />
    </>
  );
}
