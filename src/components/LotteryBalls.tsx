type Props = {
  values: string[];
  filled?: boolean;
  /** When given, values in this list are drawn filled with a tick; the rest are plain. */
  marked?: string[];
};

/** A row of numbers. Read out as one list for screen readers. */
export function LotteryBalls({ values, filled = true, marked }: Props) {
  const hit = marked ? new Set(marked) : null;
  return (
    <span className="ballrow" role="img" aria-label={values.join(" ")}>
      {values.map((v, i) => {
        const isHit = hit ? hit.has(v) : filled;
        return (
          <span key={`${v}-${i}`} className={isHit ? "ball" : "ball plain"} aria-hidden="true">
            {v}
            {hit && isHit ? " ✓" : ""}
          </span>
        );
      })}
    </span>
  );
}
