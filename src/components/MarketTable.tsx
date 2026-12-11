import { Sparkline } from "@/components/Sparkline";
import { SourceIcon } from "@/components/SourceIcon";
import { formatChange, formatDelta, formatValue } from "@/lib/marketFormat";
import type { MarketRow } from "@/lib/marketData";
import type { T } from "@/lib/t";

type Props = { rows: MarketRow[]; sparklines: boolean; t: T };

export function MarketTable({ rows, sparklines, t }: Props) {
  if (rows.length === 0) return <div className="empty">{t("app.markets.empty")}</div>;
  return (
    <div className="tablewrap">
      <table className="table">
        <thead>
          <tr>
            <th>{t("app.markets.market")}</th>
            <th className="num">{t("app.markets.last")}</th>
            <th className="num">{t("app.markets.change")}</th>
            {sparklines ? <th className="deskonly">{t("app.markets.trend")}</th> : null}
            <th className="deskonly">{t("app.markets.updated")}</th>
            <th className="deskonly">{t("app.markets.source")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const ch = r.group === "Positioning" ? formatDelta(r.change) : formatChange(r.changePct);
            return (
              <tr key={r.code}>
                <td>
                  <div>
                    {r.name}{" "}
                    <span className="phoneonly">
                      <SourceIcon sourceName={r.sourceName} pageUrl={r.pageUrl} schedule={r.schedule} latestDate={r.latestDate} />
                    </span>
                  </div>
                  <div className="muted">{r.unit}</div>
                </td>
                <td className="num">
                  {r.last === null ? "-" : formatValue(r.last)}
                  <div className="muted phoneonly">{r.latestDate ?? "-"}</div>
                </td>
                <td className={`num ${ch.dir === "flat" ? "muted" : ch.dir}`}>{ch.text}</td>
                {sparklines ? (
                  <td className="deskonly">
                    <Sparkline values={r.spark} tone={ch.dir} label={`${r.name} recent values`} />
                  </td>
                ) : null}
                <td className="muted nowrap deskonly">{r.latestDate ?? "-"}</td>
                <td className="deskonly">
                  <SourceIcon sourceName={r.sourceName} pageUrl={r.pageUrl} schedule={r.schedule} latestDate={r.latestDate} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
