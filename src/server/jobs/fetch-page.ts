import "server-only";
import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import zlib from "node:zlib";
import { isPublicAddress } from "@/lib/jobs/address";
import { isNoFetchSite } from "@/lib/jobs/links";

const USER_AGENT = "MasterPrepCareer/1.0 (personal job import)";
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 8000;

export type FetchFailure =
  | "bad_url"
  | "no_fetch_site"
  | "private_address"
  | "not_found"
  | "refused"
  | "server_error"
  | "timeout"
  | "not_html"
  | "too_many_redirects"
  | "unreachable";
export type FetchedPage = { ok: true; url: string; html: string } | { ok: false; reason: FetchFailure };

/** Tests replace these to reach a local server. Production uses the defaults. */
export type FetchOptions = {
  resolve?: (host: string) => Promise<string[]>;
  isAllowedAddress?: (ip: string) => boolean;
  allowPort?: (port: string) => boolean;
  timeoutMs?: number;
  maxBytes?: number;
};

class Failure extends Error {
  constructor(readonly reason: FetchFailure) {
    super(reason);
  }
}

const resolveAll = async (host: string) => (await dnsLookup(host, { all: true, verbatim: true })).map((a) => a.address);

function decode(body: Buffer, contentType: string): string {
  const declared = /charset\s?=\s?["']?([\w-]+)/i;
  const charset = declared.exec(contentType)?.[1] ?? declared.exec(body.subarray(0, 2048).toString("latin1"))?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

/** One request to the address that was checked. Never follows a redirect itself. */
function request(url: URL, address: string, signal: AbortSignal, maxBytes: number): Promise<{ redirect: string } | { html: string }> {
  return new Promise((resolve, reject) => {
    // The socket goes to the checked address. Asking DNS again here could give a different, private one.
    const lookup: LookupFunction = (_host, options, done) => {
      const family = isIP(address);
      if (options.all) done(null, [{ address, family }]);
      else done(null, address, family);
    };
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        lookup,
        signal,
        agent: false,
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml", "Accept-Encoding": "gzip, br, deflate" },
      },
      (res) => {
        const stop = (reason: FetchFailure) => {
          res.destroy();
          reject(new Failure(reason));
        };
        const status = res.statusCode ?? 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.destroy();
          return resolve({ redirect: res.headers.location });
        }
        if (status === 404 || status === 410) return stop("not_found");
        if (status >= 400 && status < 500) return stop("refused");
        if (status !== 200) return stop(status > 900 ? "refused" : "server_error");
        const type = res.headers["content-type"] ?? "";
        if (!/^\s*(text\/html|application\/xhtml\+xml)\b/i.test(type)) return stop("not_html");

        let body: Readable = res;
        const encoding = res.headers["content-encoding"]?.trim().toLowerCase();
        if (encoding && encoding !== "identity") {
          const unpack = { gzip: zlib.createGunzip, "x-gzip": zlib.createGunzip, br: zlib.createBrotliDecompress, deflate: zlib.createInflate }[encoding];
          if (!unpack) return stop("not_html");
          const stream = unpack();
          res.on("error", (error) => stream.destroy(error));
          body = res.pipe(stream);
        }
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => resolve({ html: decode(Buffer.concat(chunks).subarray(0, maxBytes), type) });
        body.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          // Counted after unpacking, so a small compressed answer cannot grow without limit. The start of a long page is enough.
          if (size >= maxBytes) {
            finish();
            res.destroy();
            body.destroy();
          }
        });
        body.on("end", finish);
        body.on("error", reject);
        res.on("aborted", () => reject(new Failure("unreachable")));
      },
    );
    req.on("error", reject);
  });
}

function withSignal<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

/**
 * Fetches a page a person asked for without letting the link reach anything inside our network.
 * Every hop is checked again: protocol, port, credentials, site and address.
 */
export async function fetchPage(start: string, options: FetchOptions = {}): Promise<FetchedPage> {
  const { resolve = resolveAll, isAllowedAddress = isPublicAddress, allowPort = (port) => port === "", timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    let url = new URL(start);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || !allowPort(url.port)) throw new Failure("bad_url");
      if (isNoFetchSite(url.hostname)) throw new Failure("no_fetch_site");
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const addresses = isIP(host) ? [host] : await withSignal(resolve(host), signal);
      if (!addresses[0]) throw new Failure("unreachable");
      if (!addresses.every(isAllowedAddress)) throw new Failure("private_address");
      // Many serverless hosts have no IPv6 route out.
      const address = addresses.find((ip) => isIP(ip) === 4) ?? addresses[0];
      const answer = await request(url, address, signal, maxBytes);
      if ("html" in answer) return { ok: true, url: url.href, html: answer.html };
      url = new URL(answer.redirect, url);
    }
    return { ok: false, reason: "too_many_redirects" };
  } catch (error) {
    if (error instanceof Failure) return { ok: false, reason: error.reason };
    if (signal.aborted) return { ok: false, reason: "timeout" };
    if (error instanceof TypeError) return { ok: false, reason: "bad_url" };
    return { ok: false, reason: "unreachable" };
  }
}
