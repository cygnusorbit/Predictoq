import { ARCHIVE_SOURCES, SOURCES } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";
import type { T } from "@/lib/t";

/** Marks results as official data and links to the page they come from. `archive` is the number of third-party archive draws counted now: when above 0, the archive's source and licence are credited too. */
export function OfficialSource({ code, t, compact = false, archive = 0 }: { code: GameCode; t: T; compact?: boolean; archive?: number }) {
  const source = SOURCES[code];
  const extra = archive > 0 ? ARCHIVE_SOURCES[code] : undefined;
  return (
    <>
      <div className="row srcrow">
        <span className="badge good">{t("app.lottery.officialBadge")}</span>
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          {t("app.lottery.sourceLink", { source: source.name })}
        </a>
        {compact ? null : <span className="muted">{t("app.lottery.officialNote", { source: source.name })}</span>}
      </div>
      {extra ? (
        <div className="row srcrow">
          <span className="badge warn">{t("app.lottery.archiveBadge")}</span>
          <a href={extra.url} target="_blank" rel="noopener noreferrer">{extra.name}</a>
          <a href={extra.licenceUrl} target="_blank" rel="noopener noreferrer license">{extra.licence}</a>
          {compact ? null : <span className="muted">{t("app.lottery.archiveNote", { count: archive.toLocaleString("en-US") })}</span>}
        </div>
      ) : null}
    </>
  );
}
