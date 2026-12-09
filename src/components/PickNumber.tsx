"use client";

export const FILL_4D_EVENT = "predictoq:fill4d";

type Props = { value: string; className?: string };

/** A prize number you can click: it fills the 4-digit search boxes on the same page. */
export function PickNumber({ value, className }: Props) {
  const pick = () => window.dispatchEvent(new CustomEvent<string>(FILL_4D_EVENT, { detail: value }));
  return (
    <button type="button" className={className ? `pickable ${className}` : "pickable"} onClick={pick} title={`Search ${value}`}>
      {value}
    </button>
  );
}
