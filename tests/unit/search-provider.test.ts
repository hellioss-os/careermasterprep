import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ FIRECRAWL_API_KEY: undefined as string | undefined, FIRECRAWL_BASE_URL: undefined as string | undefined }));
vi.mock("@/lib/env", () => ({ env: () => settings }));
const { searchWeb } = await import("@/server/discovery/search/provider");

let server: http.Server;
let seen: { path?: string; auth?: string; body?: unknown }[] = [];
let reply: { status: number; body: string };
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
      res.writeHead(reply.status, { "content-type": "application/json" }).end(reply.body);
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  settings.FIRECRAWL_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((done) => server.close(done)));
beforeEach(() => {
  seen = [];
  settings.FIRECRAWL_API_KEY = "not-a-real-key";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the search index", () => {
  it("sends no request without a key", async () => {
    settings.FIRECRAWL_API_KEY = undefined;
    expect(await searchWeb("x")).toMatchObject({ ok: false, reason: "not_set_up" });
    expect(seen).toEqual([]);
  });
  it("asks for results only, and drops what is not a web address", async () => {
    reply = { status: 200, body: JSON.stringify({ success: true, creditsUsed: 2, data: { web: [{ url: "https://example.com/a", title: " Analyst ", description: "Text", position: 1 }, { url: "javascript:alert(1)", title: "Bad" }, "odd"] } }) };
    expect(await searchWeb("graduate analyst", { limit: 5 })).toEqual({ ok: true, creditsUsed: 2, results: [{ url: "https://example.com/a", title: "Analyst", excerpt: "Text" }] });
    expect(seen).toEqual([{ path: "/v2/search", auth: "Bearer not-a-real-key", body: { query: "graduate analyst", limit: 5, sources: ["web"], lane: "instant" } }]);
  });
  it.each([["month", "qdr:m"], ["quarter", "qdr:m3"]] as const)("can ask for the last %s only", async (within, tbs) => {
    reply = { status: 200, body: JSON.stringify({ success: true, data: {} }) };
    expect(await searchWeb("x", { within })).toMatchObject({ ok: true, results: [] });
    expect(seen[0]!.body).toMatchObject({ query: "x", tbs });
  });
  it.each([
    [401, "{}", "bad_key"],
    [402, "{}", "no_credits"],
    [429, "{}", "slow_down"],
    [500, "{}", "unavailable"],
    [200, "not json", "unavailable"],
    [200, '{"success":false}', "unavailable"],
  ])("says plainly what went wrong: %s %s", async (status, body, reason) => {
    reply = { status, body };
    const answer = await searchWeb("x");
    expect(answer).toMatchObject({ ok: false, reason });
    expect(JSON.stringify(answer)).not.toContain("not-a-real-key");
  });
});
