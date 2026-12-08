import { createEiaCollector } from "@/lib/collectors/eia";
import type { Collector, CollectorResult } from "@/lib/collectors/types";
import { recordFlags } from "@/lib/checks";
import { formatHealthNote } from "@/lib/health";
import { sendTelegram } from "@/lib/notify";
import { runCollectors } from "@/lib/runner";
import { createCftcCollector } from "@/lib/collectors/cftc";
import { createMarsCollector } from "@/lib/collectors/mars";
import { createNassCollector } from "@/lib/collectors/nass";
import { CFTC_SERIES, EIA_DAILY_SERIES, EIA_SERIES, MARS_SERIES, NASS_SERIES } from "@/lib/seriesConfig";

export type DailyOptions = {
  collectors: Collector[];
  seriesCodes: string[];
  locale?: string;
  now?: Date;
  telegram?: { token: string; chatId: string; fetchImpl?: typeof fetch };
};

export type DailyOutcome = {
  results: CollectorResult[];
  newFlags: number;
  note: string;
  ok: boolean;
  telegramSent: boolean;
};

/** One daily run: collect, check the data, build the health note, send it to Telegram when configured. */
export async function runDaily(opts: DailyOptions): Promise<DailyOutcome> {
  const results = await runCollectors(opts.collectors, opts.now ?? new Date());

  let newFlags = 0;
  for (const code of opts.seriesCodes) newFlags += await recordFlags(code);

  const note = formatHealthNote(results, newFlags, opts.locale ?? "en");

  let telegramSent = false;
  if (opts.telegram) {
    try {
      await sendTelegram({ ...opts.telegram, text: note });
      telegramSent = true;
    } catch {
      telegramSent = false; // A Telegram problem must never hide the data result.
    }
  }
  return { results, newFlags, note, ok: results.every((r) => r.status === "ok"), telegramSent };
}

/** Builds the real daily setup from environment variables. */
export function dailyOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): DailyOptions {
  const collectors: Collector[] = [];
  if (env.EIA_API_KEY) collectors.push(createEiaCollector({ apiKey: env.EIA_API_KEY, seriesMap: EIA_SERIES }));
  if (env.NASS_API_KEY) collectors.push(createNassCollector({ apiKey: env.NASS_API_KEY, seriesMap: NASS_SERIES }));
  if (env.MARS_API_KEY) collectors.push(createMarsCollector({ apiKey: env.MARS_API_KEY, seriesMap: MARS_SERIES }));
  collectors.push(createCftcCollector({ seriesMap: CFTC_SERIES }));
  return {
    collectors,
    seriesCodes: EIA_DAILY_SERIES,
    locale: env.NOTE_LOCALE ?? "en",
    telegram:
      env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
        ? { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID }
        : undefined,
  };
}
