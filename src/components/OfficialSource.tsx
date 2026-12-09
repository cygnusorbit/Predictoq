import { SOURCES } from "@/lib/lottery/countries";
import type { GameCode } from "@/lib/lottery/normalize";
import type { T } from "@/lib/t";

/** Marks results as official data and links to the page they come from. */
export function OfficialSource({ code, t, compact = false }: { code: GameCode; t: T; compact?: boolean }) {
  const source = SOURCES[code];
  return (
    <div className="row">
      <span className="badge good">{t("app.lottery.officialBadge")}</span>
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        {t("app.lottery.sourceLink", { source: source.name })}
      </a>
      {compact ? null : <span className="muted">{t("app.lottery.officialNote", { source: source.name })}</span>}
    </div>
  );
}
