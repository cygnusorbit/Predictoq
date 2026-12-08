type Props = {
  sourceName: string;
  pageUrl: string;
  schedule?: string;
  latestDate?: string | null;
};

/** Small "i" next to every number. Opens a popover with the official source. Works without script. */
export function SourceIcon({ sourceName, pageUrl, schedule, latestDate }: Props) {
  return (
    <details className="src">
      <summary aria-label={`Source: ${sourceName}`}>i</summary>
      <div className="srcpop">
        <div><strong>{sourceName}</strong></div>
        {schedule ? <div className="muted">{schedule}</div> : null}
        {latestDate ? <div className="muted">Latest data: {latestDate}</div> : null}
        <div>
          <a href={pageUrl} target="_blank" rel="noopener noreferrer">Official page</a>
          {" · "}
          <a href="/library">Data Library</a>
        </div>
      </div>
    </details>
  );
}
