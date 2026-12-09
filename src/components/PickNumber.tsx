"use client";

export const FILL_4D_EVENT = "predictoq:fill4d";
export const FILL_NUM_EVENT = "predictoq:fillnum";

type Props = { value: string; className?: string; event?: string };

/** A prize number you can click: it fills the search boxes on the same page. */
export function PickNumber({ value, className, event = FILL_4D_EVENT }: Props) {
  const pick = () => window.dispatchEvent(new CustomEvent<string>(event, { detail: value }));
  return (
    <button type="button" className={className ? `pickable ${className}` : "pickable"} onClick={pick} title={`Search ${value}`}>
      {value}
    </button>
  );
}
