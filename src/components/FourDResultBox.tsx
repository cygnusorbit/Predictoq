import { PickNumber } from "@/components/PickNumber";

type Props = {
  title: string;
  heading: string;
  first: string;
  second: string;
  third: string;
  starter: string[];
  consolation: string[];
  labels: { first: string; second: string; third: string; starter: string; consolation: string };
  /** Numbers to highlight, for example the one just searched for. */
  marked?: string[];
  /** "exact" is the number searched for; "order" is the same digits in another order. */
  markKind?: "exact" | "order";
  /** False shows plain numbers that do not fill a search box (pages without one, such as Games). */
  pickable?: boolean;
  /** Smaller starter and consolation numbers, for several cards side by side. */
  compact?: boolean;
};

/** One 4D draw as a card: three top prizes in a row, then starter and consolation numbers side by side. */
export function FourDResultBox({ title, heading, first, second, third, starter, consolation, labels, marked = [], markKind = "exact", pickable = true, compact = false }: Props) {
  const show = (value: string, className?: string) =>
    pickable ? <PickNumber value={value} className={className} /> : <span className={className}>{value}</span>;
  const hitClass = markKind === "order" ? "hit order" : "hit";
  const isHit = (v: string): boolean => marked.includes(v);
  const top = [
    { label: labels.first, value: first },
    { label: labels.second, value: second },
    { label: labels.third, value: third },
  ];
  const groups = [
    { label: labels.starter, values: starter },
    { label: labels.consolation, values: consolation },
  ];
  return (
    <section className={compact ? "drawbox compact" : "drawbox"} aria-label={`${title}, ${heading}`}>
      <header className="drawbox-head">
        <strong>{title}</strong>
        <span className="muted">{heading}</span>
      </header>
      <div className="prizes3">
        {top.map((p) => (
          <div className="prize" key={p.label}>
            <span className="prizelabel">{p.label}</span>
            {show(p.value, isHit(p.value) ? `prizenum ${hitClass}` : "prizenum")}
          </div>
        ))}
      </div>
      <div className="prizes2">
        {groups.map((g) => (
          <div className="prizegroup" key={g.label}>
            <span className="prizelabel">{g.label}</span>
            <ul className="numgrid">
              {g.values.map((v, i) => (
                <li key={`${v}-${i}`} className={isHit(v) ? hitClass : undefined}>{show(v)}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
