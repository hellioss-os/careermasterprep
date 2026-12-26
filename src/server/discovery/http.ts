import "server-only";

const AGENT = "MasterPrepCareer/1.0 (job discovery)";
const TIMEOUT_MS = 45_000;
/** The largest board in the list is about 15 MB with descriptions. */
const MAX_BYTES = 30_000_000;
const PAUSE_MS = 400;
const LONGEST_WAIT_MS = 30_000;

/** Its message is shown to people, so it names what happened and nothing internal. */
export class SourceProblem extends Error {
  constructor(
    message: string,
    /** The address leads nowhere. That is an answer, unlike a source that is down. */
    readonly gone = false,
  ) {
    super(message);
  }
}

export type ReaderOptions = {
  fetch?: typeof fetch;
  /** Time to stop, as Date.now() milliseconds. */
  until?: number;
  pauseMs?: number;
  timeoutMs?: number;
  maxBytes?: number;
  sleep?: (ms: number) => Promise<void>;
};
export type Reader = { json: (url: string) => Promise<unknown>; text: (url: string) => Promise<string>; timeLeft: () => number };

async function body(response: Response, maxBytes: number): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (!response.body) return "";
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    // Leaving the loop cancels the rest of the download.
    if (size > maxBytes) throw new SourceProblem("The answer was too large to read.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Reads one host politely: one request at a time, a pause between them, one retry, and it waits when asked to. */
export function createReader(options: ReaderOptions = {}): Reader {
  const { until = Infinity, pauseMs = PAUSE_MS, timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const timeLeft = () => until - Date.now();
  let last = 0;
  let queue: Promise<unknown> = Promise.resolve();

  async function once(url: string, accept: string): Promise<{ text: string } | { problem: string; waitMs: number | null }> {
    const wait = last + pauseMs - Date.now();
    if (wait > 0) await sleep(wait);
    if (timeLeft() < 1000) throw new SourceProblem("There was no time left to read it. It is first in line next time.");
    try {
      const signal = AbortSignal.timeout(Math.min(timeoutMs, timeLeft()));
      const response = await (options.fetch ?? fetch)(url, { headers: { "user-agent": AGENT, accept }, redirect: "error", cache: "no-store", signal });
      if (response.ok) return { text: await body(response, maxBytes) };
      await response.body?.cancel();
      if (response.status === 404) throw new SourceProblem("There is no board at this address any more.", true);
      if (response.status === 429) {
        const asked = Number(response.headers.get("retry-after"));
        return { problem: "The source asked us to slow down.", waitMs: asked > 0 ? asked * 1000 : 5000 };
      }
      if (response.status >= 500) return { problem: `The source had a problem of its own (code ${response.status}).`, waitMs: 2000 };
      throw new SourceProblem(`The source refused the request (code ${response.status}).`);
    } catch (error) {
      if (error instanceof SourceProblem) throw error;
      const slow = error instanceof Error && error.name === "TimeoutError";
      return { problem: slow ? "The source did not answer in time." : "The source could not be reached.", waitMs: slow ? null : 2000 };
    } finally {
      last = Date.now();
    }
  }

  async function read(url: string, accept: string): Promise<string> {
    const first = await once(url, accept);
    if ("text" in first) return first.text;
    // Waiting longer than this would hold up every other board, so it stays failed until the next refresh.
    if (first.waitMs === null || first.waitMs > LONGEST_WAIT_MS || first.waitMs > timeLeft()) throw new SourceProblem(first.problem);
    await sleep(first.waitMs);
    const second = await once(url, accept);
    if ("text" in second) return second.text;
    throw new SourceProblem(second.problem);
  }

  const text = (url: string, accept = "text/plain, text/csv, text/html") => {
    const result = queue.then(() => read(url, accept));
    queue = result.catch(() => {});
    return result;
  };
  return {
    timeLeft,
    text: (url) => text(url),
    json: async (url) => {
      const answer = await text(url, "application/json");
      try {
        return JSON.parse(answer) as unknown;
      } catch {
        throw new SourceProblem("The answer was not in the expected form.");
      }
    },
  };
}
