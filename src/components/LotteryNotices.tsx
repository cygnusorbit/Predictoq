import type { T } from "@/lib/t";

export function LotteryOff({ t }: { t: T }) {
  return (
    <div className="panel">
      <h2>{t("app.off.title")}</h2>
      <p className="muted">{t("app.off.text")}</p>
    </div>
  );
}

export function LotteryPreview({ t }: { t: T }) {
  return <div className="notice" role="status">{t("app.lottery.preview")}</div>;
}
