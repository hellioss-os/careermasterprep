import "server-only";
import { isSearchOnly } from "@/lib/discovery/search-only";

/** The name a site's robots.txt can address. */
export const AGENT_NAME = "MasterPrepCareer";
const AGENT = `${AGENT_NAME}/1.0 (job discovery)`;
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
    /** The code the source answered with, when it answered. */
    readonly status: number | null = null,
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
  /** How long to wait each time a source asks to slow down and does not say for how long. After the last it is left alone. */
  patienceMs?: number[];
};
export type Opened = { bytes: Uint8Array } | { redirect: string };
export type Reader = {
  json: (url: string) => Promise<unknown>;
  text: (url: string) => Promise<string>;
  /** One request to a website. A redirect is handed back, because where it leads has to be allowed too. */
  open: (url: string) => Promise<Opened>;
  timeLeft: () => number;
  /** Lengthens the pause between requests, for a site that asks for it. */
  slowTo: (ms: number) => void;
};

/** The one place that decides whether a request may leave at all. */
function refuseAddress(address: string): void {
  const url = URL.canParse(address) ? new URL(address) : null;
  // Addresses come out of sitemaps and search results too, so nothing but ordinary websites passes.
  if (!url || url.protocol !== "https:" || url.port || url.username || !/\.[a-z][a-z\d-]+\.?$/i.test(url.hostname)) throw new SourceProblem("The address is not one of a public website.");
  if (isSearchOnly(url.hostname)) throw new SourceProblem("This site does not allow other apps to read its pages.");
}

async function body(response: Response, maxBytes: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (!response.body) return new Uint8Array();
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    // Leaving the loop cancels the rest of the download.
    if (size > maxBytes) throw new SourceProblem("The answer was too large to read.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Reads one host politely: one request at a time, a pause between them, one retry, and it waits when asked to. */
export function createReader(options: ReaderOptions = {}): Reader {
  const { until = Infinity, timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES, patienceMs = [5000] } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const timeLeft = () => until - Date.now();
  let pauseMs = options.pauseMs ?? PAUSE_MS;
  let last = 0;
  let queue: Promise<unknown> = Promise.resolve();

  async function once(url: string, accept: string, redirect: "error" | "manual"): Promise<Opened | { problem: string; waitMs: number | null; status: number | null }> {
    const wait = last + pauseMs - Date.now();
    if (wait > 0) await sleep(wait);
    if (timeLeft() < 1000) throw new SourceProblem("There was no time left to read it. It is first in line next time.");
    try {
      const signal = AbortSignal.timeout(Math.min(timeoutMs, timeLeft()));
      const response = await (options.fetch ?? fetch)(url, { headers: { "user-agent": AGENT, accept }, redirect, cache: "no-store", signal });
      const { status } = response;
      if (response.ok) return { bytes: await body(response, maxBytes) };
      await response.body?.cancel();
      const target = status >= 300 && status < 400 && response.headers.get("location");
      if (target && URL.canParse(target, url)) return { redirect: new URL(target, url).href };
      if (status === 404 || status === 410) throw new SourceProblem("There is nothing at this address any more.", true, status);
      if (status === 429) {
        const asked = Number(response.headers.get("retry-after"));
        return { problem: "The source asked us to slow down.", waitMs: asked > 0 ? asked * 1000 : null, status };
      }
      if (status >= 500) return { problem: `The source had a problem of its own (code ${status}).`, waitMs: 2000, status };
      throw new SourceProblem(`The source refused the request (code ${status}).`, false, status);
    } catch (error) {
      if (error instanceof SourceProblem) throw error;
      const slow = error instanceof Error && error.name === "TimeoutError";
      return { problem: slow ? "The source did not answer in time." : "The source could not be reached.", waitMs: slow ? null : 2000, status: null };
    } finally {
      last = Date.now();
    }
  }

  async function read(url: string, accept: string, redirect: "error" | "manual"): Promise<Opened> {
    for (let tries = 0; ; tries++) {
      const answer = await once(url, accept, redirect);
      if (!("problem" in answer)) return answer;
      const waitMs = answer.status === 429 ? (tries < patienceMs.length ? Math.max(answer.waitMs ?? 0, patienceMs[tries]!) : null) : tries === 0 ? answer.waitMs : null;
      // Waiting longer than this would hold up every other board, so it stays failed until the next refresh.
      if (waitMs === null || waitMs > LONGEST_WAIT_MS || waitMs > timeLeft()) throw new SourceProblem(answer.problem, false, answer.status);
      await sleep(waitMs);
    }
  }

  const request = async (url: string, accept: string, redirect: "error" | "manual") => {
    refuseAddress(url);
    const result = queue.then(() => read(url, accept, redirect));
    queue = result.catch(() => {});
    return result;
  };
  const text = async (url: string, accept = "text/plain, text/csv, text/html") => {
    const answer = await request(url, accept, "error");
    if ("redirect" in answer) throw new SourceProblem("The source has moved to another address.");
    return new TextDecoder().decode(answer.bytes);
  };
  return {
    timeLeft,
    slowTo: (ms) => {
      pauseMs = Math.max(pauseMs, ms);
    },
    open: (url) => request(url, "text/html, application/xhtml+xml, application/xml, text/plain;q=0.8, */*;q=0.5", "manual"),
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
