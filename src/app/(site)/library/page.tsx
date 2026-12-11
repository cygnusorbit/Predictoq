import { SourceIcon } from "@/components/SourceIcon";
import { getLibrary, type LibraryEntry } from "@/lib/library";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

async function safeLibrary(): Promise<LibraryEntry[]> {
  try {
    return await getLibrary();
  } catch {
    return [];
  }
}

export default async function LibraryPage() {
  const [s, t] = await Promise.all([getSettingValues(), getT()]);
  if (s["modules.library"] !== "1") {
    return (
      <div className="panel">
        <h2>{t("app.off.title")}</h2>
        <p className="muted">{t("app.off.text")}</p>
      </div>
    );
  }
  const entries = await safeLibrary();
  return (
    <div className="stack">
      <div>
        <h1>{t("app.library.title")}</h1>
        <p className="muted">{t("app.library.intro")}</p>
      </div>
      <section className="panel">
        {entries.length === 0 ? (
          <div className="empty">{t("app.library.empty")}</div>
        ) : (
          <div className="tablewrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("app.library.series")}</th>
                  <th>{t("app.library.source")}</th>
                  <th>{t("app.library.schedule")}</th>
                  <th>{t("app.library.license")}</th>
                  <th>{t("app.library.latest")}</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.seriesCode}>
                    <td>
                      <div>{e.seriesUrl ? <a href={e.seriesUrl} target="_blank" rel="noopener noreferrer">{e.seriesName}</a> : e.seriesName}</div>
                      <div className="muted">{e.seriesCode} · {e.unit}</div>
                    </td>
                    <td className="minw">
                      <span className="row">
                        <a href={e.pageUrl} target="_blank" rel="noopener noreferrer">{e.sourceName}</a>
                        <SourceIcon sourceName={e.sourceName} pageUrl={e.pageUrl} schedule={e.schedule} latestDate={e.latestObsDate} />
                      </span>
                    </td>
                    <td className="muted minw">
                      <div>{e.schedule}</div>
                      <div>{t("app.library.timezone")}: {e.timezone}</div>
                    </td>
                    <td className="muted minw wrapany">{e.license}</td>
                    <td className="muted">
                      <div className="nowrap">{e.latestObsDate ?? "-"}</div>
                      <div>{t("app.library.collected")}: <span className="nowrap">{e.lastCollectedAt ? e.lastCollectedAt.slice(0, 16).replace("T", " ") + " UTC" : "-"}</span></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
