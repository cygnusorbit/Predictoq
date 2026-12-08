import { getTranslator } from "@/lib/i18n";
import type { CollectorResult } from "@/lib/collectors/types";

export function formatHealthNote(results: CollectorResult[], newFlags: number, locale: string): string {
  const t = getTranslator(locale);
  const lines = [t("health.title")];
  for (const r of results) {
    lines.push(
      r.status === "ok"
        ? t("health.collectorOk", { name: r.collector, rows: r.rowsAdded })
        : t("health.collectorFailed", { name: r.collector, message: r.message }),
    );
  }
  if (newFlags > 0) lines.push(t("health.flags", { count: newFlags }));
  lines.push(results.some((r) => r.status === "failed") ? t("health.someFailed") : t("health.allOk"));
  return lines.join("\n");
}
