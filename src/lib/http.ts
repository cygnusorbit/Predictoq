export class SourceUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceUnavailable";
  }
}

export type HttpGetOptions = {
  headers?: Record<string, string>;
  retries?: number;
  waitMs?: number;
  fetchImpl?: typeof fetch;
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * GET with retries. Throws SourceUnavailable after the last try, or when the body is empty.
 * Error messages never include the URL, because it may carry an API key.
 */
export async function httpGet(url: string, opts: HttpGetOptions = {}): Promise<string> {
  const tries = opts.retries ?? 3;
  const waitMs = opts.waitMs ?? 5000;
  const doFetch = opts.fetchImpl ?? fetch;
  let lastProblem = "no attempt made";

  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const response = await doFetch(url, { headers: opts.headers });
      if (!response.ok) {
        lastProblem = `HTTP ${response.status}`;
      } else {
        const body = await response.text();
        if (body.trim() !== "") return body;
        lastProblem = "empty response";
      }
    } catch {
      lastProblem = "network error";
    }
    if (attempt < tries) await sleep(waitMs);
  }
  throw new SourceUnavailable(`Source unavailable after ${tries} tries: ${lastProblem}`);
}
