import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fetchPage, type FetchOptions } from "@/server/jobs/fetch-page";

let server: http.Server;
let base: string;
const seen: http.IncomingMessage[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    seen.push(req);
    const path = req.url ?? "";
    const html = (body: string | Buffer, headers = {}) => res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", ...headers }).end(body);
    const go = (location: string) => res.writeHead(302, { Location: location }).end();
    if (path === "/ok") return html("<h1>Analyst</h1>");
    if (path === "/gzip") return html(zlib.gzipSync("<h1>Packed</h1>"), { "Content-Encoding": "gzip" });
    if (path === "/bomb") return html(zlib.gzipSync(Buffer.alloc(20_000_000, 97)), { "Content-Encoding": "gzip" });
    if (path === "/latin") return res.writeHead(200, { "Content-Type": "text/html; charset=iso-8859-1" }).end(Buffer.from("caf\u00e9", "latin1"));
    if (path === "/endless") {
      res.writeHead(200, { "Content-Type": "text/html" });
      const timer = setInterval(() => res.write("x".repeat(50_000)), 1);
      return res.on("close", () => clearInterval(timer));
    }
    if (path === "/slow") return res.writeHead(200, { "Content-Type": "text/html" }).write("<h1>");
    if (path === "/pdf") return res.writeHead(200, { "Content-Type": "application/pdf" }).end("%PDF");
    if (path === "/loop") return go("/loop");
    const to = path.startsWith("/to?") && decodeURIComponent(path.slice(4));
    if (to) return go(to);
    res.writeHead(Number(path.slice(1)) || 404, { "Content-Type": "text/html" }).end("no");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://jobs.example:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const local: FetchOptions = { resolve: async () => ["127.0.0.1"], isAllowedAddress: (ip) => ip === "127.0.0.1", allowPort: () => true, timeoutMs: 2000 };
const get = (path: string, options: FetchOptions = {}) => fetchPage(path.startsWith("/") ? base + path : path, { ...local, ...options });

describe("fetchPage", () => {
  it("reads a page and says who is asking", async () => {
    expect(await get("/ok")).toEqual({ ok: true, url: `${base}/ok`, html: "<h1>Analyst</h1>" });
    expect(seen.at(-1)?.headers).toMatchObject({ "user-agent": "MasterPrepCareer/1.0 (personal job import)", host: base.slice(7) });
  });
  it("unpacks and decodes", async () => {
    expect(await get("/gzip")).toMatchObject({ html: "<h1>Packed</h1>" });
    expect(await get("/latin")).toMatchObject({ html: "café" });
  });
  it.each([
    ["/404", "not_found"],
    ["/401", "refused"],
    ["/403", "refused"],
    ["/429", "refused"],
    ["/999", "refused"],
    ["/503", "server_error"],
    ["/pdf", "not_html"],
    ["/loop", "too_many_redirects"],
  ])("%s gives %s", async (path, reason) => expect(await get(path)).toEqual({ ok: false, reason }));

  it("stops at the size limit, also for compressed pages", async () => {
    for (const path of ["/endless", "/bomb"]) {
      const page = await get(path);
      expect(page.ok && page.html.length).toBe(2 * 1024 * 1024);
    }
  });
  it("has one time limit for everything, DNS included", async () => {
    expect(await get("/slow", { timeoutMs: 200 })).toEqual({ ok: false, reason: "timeout" });
    expect(await get("/ok", { timeoutMs: 100, resolve: () => new Promise(() => {}) })).toEqual({ ok: false, reason: "timeout" });
  });
  it("follows a redirect and reports where it ended", async () => expect(await get("/to?/ok")).toMatchObject({ ok: true, url: `${base}/ok` }));

  it.each([
    ["http://169.254.169.254/latest/meta-data", "private_address"],
    ["http://[::1]/", "private_address"],
    ["http://167772161/", "private_address"],
    ["file:///etc/passwd", "bad_url"],
    ["http://me:secret@jobs.example/", "bad_url"],
    ["https://www.linkedin.com/jobs/view/1", "no_fetch_site"],
  ])("checks the target of a redirect: %s", async (target, reason) => {
    expect(await get(`/to?${encodeURIComponent(target)}`)).toEqual({ ok: false, reason });
  });

  it("refuses a name when any of its addresses is private", async () => {
    const isAllowedAddress = undefined;
    expect(await get("/ok", { resolve: async () => ["8.8.8.8", "10.0.0.1"], isAllowedAddress })).toEqual({ ok: false, reason: "private_address" });
  });
  it("connects to the address it checked, without asking DNS again", async () => {
    const resolve = vi.fn().mockResolvedValueOnce(["127.0.0.1"]).mockResolvedValue(["10.0.0.1"]);
    expect(await get("/ok", { resolve })).toMatchObject({ ok: true });
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it("is strict by default", async () => {
    const before = seen.length;
    const port = new URL(base).port;
    for (const url of [`http://127.0.0.1/`, "http://localhost/", "http://0x7f.1/", "http://[::ffff:127.0.0.1]/"]) expect(await fetchPage(url), url).toEqual({ ok: false, reason: "private_address" });
    for (const url of [`http://127.0.0.1:${port}/ok`, "https://example.com:8443/", "ftp://example.com/", "nonsense"]) expect(await fetchPage(url), url).toEqual({ ok: false, reason: "bad_url" });
    expect(await fetchPage("https://id.indeed.com/viewjob?jk=1")).toEqual({ ok: false, reason: "no_fetch_site" });
    expect(seen.length).toBe(before);
  });
});
