import { writeAudit } from "@/lib/audit";
import { checkPageData, publishBlockers, wordingHits } from "@/lib/builder/pageData";
import { claimDue, dueDrafts, getDraft, getPage, pageAddress, publishDraft } from "@/lib/builder/store";
import { getSettingValues } from "@/lib/settings";

/**
 * Scheduled publishing (Phase B7). A due draft is published only if it is still the exact draft that was scheduled,
 * the page still exists, and it passes the same checks as the Publish button. Otherwise the schedule is dropped and
 * the reason is written to the audit log. Each draft is claimed first, so two runners never publish it twice.
 */
export async function runScheduled(nowIso = new Date().toISOString()): Promise<{ published: number; dropped: number }> {
  const due = await dueDrafts(nowIso);
  if (due.length === 0) return { published: 0, dropped: 0 };
  const keep = Number((await getSettingValues())["pages.keepVersions"]) || 50;
  let published = 0;
  let dropped = 0;
  for (const d of due) {
    if (!(await claimDue(d.id))) continue;
    const where = await pageAddress(d.pageId);
    const [page, draft] = await Promise.all([getPage(d.pageId), getDraft(d.pageId, d.lang)]);
    let reason: string | null = null;
    if (!page) reason = "the page was deleted";
    else if (!draft || draft.hash !== d.hash) reason = "the draft changed after it was scheduled";
    else {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(draft.json);
      } catch {
        parsed = null;
      }
      const checked = checkPageData(parsed);
      if (!checked.ok) reason = `the draft failed the page check (${checked.error.code})`;
      else if (publishBlockers(checked.data).length > 0) reason = "the draft has things to fix before publishing";
      else if (!d.accept && wordingHits(checked.data).length > 0) reason = "the draft has words that need confirming";
    }
    if (reason) {
      dropped += 1;
      await writeAudit("system", "page_schedule_dropped", where, `${d.lang}: ${reason}`);
      continue;
    }
    await publishDraft(d.pageId, d.lang, d.by, keep);
    published += 1;
    await writeAudit("system", "page_publish_scheduled", where, `${d.lang}, scheduled by user ${d.by}`);
  }
  return { published, dropped };
}

let lastRun = 0;
/** Runs the scheduler at most once a minute per server process; used on public requests so no cron is needed. */
export async function runScheduledSoon(): Promise<void> {
  const now = Date.now();
  if (now - lastRun < 60_000) return;
  lastRun = now;
  try {
    await runScheduled(new Date(now).toISOString());
  } catch {
    // A failed run is retried on a later request; the site must never fail because of it.
  }
}
