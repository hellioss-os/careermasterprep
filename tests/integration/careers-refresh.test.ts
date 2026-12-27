import { and, eq, like, sql } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/refresh/route";
import { db, postings, skippedPages, sourceChecks, syncLog } from "@/db";
import type { CareerSite } from "@/lib/discovery/types";
import { refreshCareers } from "@/server/discovery/careers";
import { describeDb } from "./helpers";

const run = crypto.randomUUID().slice(0, 8);
const HOST = `https://careers-${run}.example.com`;
const site = (name: string, more: Partial<CareerSite> = {}): CareerSite => ({
  adapter: "careers",
  board: `test-${run}-${name}`,
  company: `Testco ${run}`,
  sector: "consulting",
  platform: "company",
  sitemaps: [`${HOST}/sitemap.xml`],
  pages: /\/job\//,
  verifiedOn: "2026-12-27",
  ...more,
});

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const TEXT = "You will help clients answer difficult questions, prepare analyses and present what you found to them. ".repeat(3);
const vacancy = (title: string, more: Record<string, unknown> = {}) =>
  `<html><body><script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title, description: `<p>${TEXT}</p>`, datePosted: day(-5), validThrough: day(20), hiringOrganization: "Legal Entity 0042", jobLocation: { address: { addressLocality: "Singapore", addressCountry: "SG" } }, ...more })}</script></body></html>`;
const address = (id: number, slug = "Singapore-Graduate-Consultant") => `${HOST}/job/${slug}/${id}/`;
const map = (urls: string[], end = "</urlset>") => `<urlset>${urls.map((u) => `<url><loc>${u.split(" ")[0]}</loc>${u.split(" ")[1] ? `<lastmod>${u.split(" ")[1]}</lastmod>` : ""}</url>`).join("")}${end}`;

/** Each address answers with what the test puts here. */
let web: Map<string, string | number>;
let asked: string[];
const fakeFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  asked.push(url);
  const answer = web.get(url) ?? 404;
  return typeof answer === "number" ? new Response("", { status: answer }) : new Response(answer);
}) as unknown as typeof fetch;
const read = async (s: CareerSite, ms = 60_000) => {
  asked = [];
  const report = await refreshCareers({ sites: [s], until: Date.now() + ms, reader: { fetch: fakeFetch, sleep: async () => {}, pauseMs: 0 } });
  return report.sites[0]!;
};
const rows = (s: CareerSite) => db().select().from(postings).where(eq(postings.board, s.board)).orderBy(postings.externalId);
const skipped = async (s: CareerSite) => (await db().select().from(skippedPages).where(eq(skippedPages.board, s.board)).orderBy(skippedPages.externalId)).map((r) => r.externalId);
const pagesAsked = () => asked.filter((u) => u.includes("/job/"));

describeDb("employers' own sites", () => {
  beforeEach(() => {
    web = new Map();
  });
  afterAll(async () => {
    for (const table of [postings, skippedPages, sourceChecks, syncLog]) await db().delete(table).where(like(table.board, `test-${run}-%`));
    vi.unstubAllEnvs();
  });

  it("stores what fits, remembers what does not, and reads nothing twice", async () => {
    const s = site("life");
    web.set(s.sitemaps[0]!, map([address(1001), address(1002), address(1003, "London-Senior-Consultant"), address(1004), `${HOST}/about`]));
    web.set(address(1001), vacancy("Graduate Consultant"));
    web.set(address(1002), vacancy("Graduate Consultant, Mumbai", { jobLocation: { address: { addressLocality: "Mumbai", addressCountry: "IN" } } }));
    web.set(address(1004), vacancy("Business Analyst", { validThrough: day(-1) }));
    expect(await read(s)).toMatchObject({ ok: true, problem: null, listed: 4, promising: 3, read: 3, stored: 1, closed: 0, complete: true, left: 0 });
    expect(await rows(s)).toMatchObject([
      { externalId: "1001", title: "Graduate Consultant", company: `Testco ${run}`, countries: ["SG"], adapter: "careers", platform: "company", via: "sitemap", url: address(1001), applyUrl: address(1001), verification: "verified", textKind: "full", postedOn: day(-5), deadline: day(20), closedAt: null, sponsorship: { status: "unknown" } },
    ]);
    expect((await rows(s))[0]!.verifiedAt).not.toBeNull();
    expect(await skipped(s)).toEqual(["1002", "1004"]);
    expect((await db().select().from(sourceChecks).where(eq(sourceChecks.board, s.board)))[0]).toMatchObject({ ok: true, openRoles: 1 });
    expect((await db().select().from(syncLog).where(eq(syncLog.board, s.board)))[0]).toMatchObject({ ok: true, listed: 4, stored: 1 });

    const before = (await rows(s))[0]!;
    expect(await read(s)).toMatchObject({ read: 0, stored: 0, closed: 0 });
    expect(pagesAsked()).toEqual([]);
    const after = (await rows(s))[0]!;
    expect(after.lastSeenAt.getTime()).toBeGreaterThan(before.lastSeenAt.getTime());
    // Seeing it in a list is not the same as opening its page.
    expect(after.verifiedAt).toEqual(before.verifiedAt);

    // One that did not fit is looked at again after two months, and forgotten when it leaves the list.
    await db().update(skippedPages).set({ readOn: day(-61) }).where(and(eq(skippedPages.board, s.board), eq(skippedPages.externalId, "1002")));
    web.set(address(1002), vacancy("Graduate Consultant"));
    web.set(s.sitemaps[0]!, map([address(1001), address(1002)]));
    expect(await read(s)).toMatchObject({ read: 1, stored: 1 });
    expect(await skipped(s)).toEqual([]);
  });

  it("closes what left a whole list, and nothing after a failure or half a list", async () => {
    const s = site("closing");
    const list = s.sitemaps[0]!;
    const open = async () => (await rows(s)).filter((r) => !r.closedAt).map((r) => r.externalId);
    web.set(list, map([address(1), address(2), address(3)].map((u) => u.replace(/(\d)\/$/, "200$1/"))));
    for (const id of [2001, 2002, 2003]) web.set(address(id), vacancy(`Graduate Consultant ${id}`));
    await read(s);
    expect(await open()).toEqual(["2001", "2002", "2003"]);

    web.set(list, 500);
    expect(await read(s)).toMatchObject({ ok: false, problem: expect.stringMatching(/code 500/), closed: 0 });
    web.set(list, "<html><body>Maintenance</body></html>");
    expect(await read(s)).toMatchObject({ ok: false, closed: 0 });
    web.set(list, map([]));
    expect(await read(s)).toMatchObject({ ok: false, closed: 0 });
    web.set(`${HOST}/robots.txt`, "User-agent: *\nDisallow: /");
    web.set(list, map([address(2001)]));
    expect(await read(s)).toMatchObject({ ok: false, problem: expect.stringMatching(/do not allow/), closed: 0 });
    web.delete(`${HOST}/robots.txt`);
    expect(await open()).toEqual(["2001", "2002", "2003"]);

    // A list that is cut off: each missing one is asked for on its own page, once a day.
    web.set(list, map([address(2001)], ""));
    expect(await read(s)).toMatchObject({ ok: true, complete: false, read: 0, closed: 0 });
    await db().update(postings).set({ requirements: sql`jsonb_set(${postings.requirements}, '{readOn}', to_jsonb(${day(-2)}::text))` }).where(eq(postings.board, s.board));
    web.delete(address(2002));
    expect(await read(s)).toMatchObject({ read: 1, closed: 1 });
    expect(await open()).toEqual(["2001", "2003"]);

    web.set(list, map([address(2001)]));
    expect(await read(s)).toMatchObject({ complete: true, closed: 1 });
    expect(await open()).toEqual(["2001"]);

    // Back in the list: open again, and still the same record.
    const [first] = await rows(s);
    web.set(list, map([address(2001), address(2003)]));
    await read(s);
    expect(await open()).toEqual(["2001", "2003"]);
    await db().update(postings).set({ deadline: day(-1) }).where(eq(postings.id, first!.id));
    web.set(address(2001), vacancy("Graduate Consultant 2001", { validThrough: day(-1) }));
    expect((await read(s)).ok).toBe(true);
    expect(await open()).toEqual(["2003"]);
  });

  it("keeps a vacancy open when its page shows something odd, and closes it when the page says so", async () => {
    const s = site("odd");
    web.set(s.sitemaps[0]!, map([address(4001), address(4002)]));
    for (const id of [4001, 4002]) web.set(address(id), vacancy(`Graduate Consultant ${id}`));
    await read(s);
    const again = () => db().update(postings).set({ requirements: sql`jsonb_set(${postings.requirements}, '{readOn}', to_jsonb(${day(-30)}::text))` }).where(eq(postings.board, s.board));
    await again();
    web.set(address(4001), "<html><body>Just a moment. Checking your browser.</body></html>");
    await read(s);
    expect((await rows(s)).map((r) => r.closedAt)).toEqual([null, null]);
    expect(await skipped(s)).toEqual([]);
    await again();
    web.set(address(4001), "<html><body><h1>Graduate Consultant 4001</h1><p>This job is no longer available.</p></body></html>");
    expect(await read(s)).toMatchObject({ closed: 1 });
    expect((await rows(s)).map((r) => r.closedAt !== null)).toEqual([true, false]);
  });

  it("asks page by page when a whole list has suddenly lost much of what was open", async () => {
    const s = site("shrunk");
    const ids = Array.from({ length: 14 }, (_, i) => 5001 + i);
    web.set(s.sitemaps[0]!, map(ids.map((id) => address(id))));
    for (const id of ids) web.set(address(id), vacancy(`Graduate Consultant ${id}`));
    await read(s);
    await db().update(postings).set({ requirements: sql`jsonb_set(${postings.requirements}, '{readOn}', to_jsonb(${day(-1)}::text))` }).where(eq(postings.board, s.board));
    web.set(s.sitemaps[0]!, map([address(5001), address(5002)]));
    web.delete(address(5003));
    expect(await read(s)).toMatchObject({ complete: false, read: 11, closed: 1 });
    expect((await rows(s)).filter((r) => r.closedAt).map((r) => r.externalId)).toEqual(["5003"]);
  });

  it("waits when a system asks for it, and then leaves the other employers on it for the next run", async () => {
    const wd = (name: string) => site(name, { platform: "workday", sitemaps: [`https://${name}-${run}.wd3.myworkdayjobs.com/x/siteMap.xml`] });
    const sites = [wd("busy-a"), wd("busy-b"), site("quiet")];
    for (const s of sites.slice(0, 2)) web.set(`${new URL(s.sitemaps[0]!).origin}/robots.txt`, 429);
    web.set(sites[2]!.sitemaps[0]!, map([address(8001)]));
    web.set(address(8001), vacancy("Graduate Consultant"));
    const waited: number[] = [];
    asked = [];
    const report = await refreshCareers({ sites, until: Date.now() + 60_000, reader: { fetch: fakeFetch, sleep: async (ms) => void waited.push(ms), pauseMs: 0 } });
    expect(report.waiting).toBe(1);
    expect(report.sites.map((s) => [s.ok, s.problem, s.stored]).sort()).toEqual([[false, "The source asked us to slow down.", 0], [true, null, 1]]);
    expect(asked.filter((u) => u.includes("myworkdayjobs"))).toHaveLength(4);
    expect(waited.filter((ms) => ms >= 5000)).toEqual([5000, 12_000, 25_000]);
  });

  it("never leaves the site of the list, whatever the list or its rules say", async () => {
    const s = site("foreign");
    web.set(s.sitemaps[0]!, map([address(6001), "https://elsewhere.example.org/job/x/6002/"]));
    web.set(address(6001), vacancy("Graduate Consultant"));
    expect(await read(s)).toMatchObject({ listed: 1, stored: 1 });
    expect(asked.every((u) => u.startsWith(HOST))).toBe(true);
  });

  it("does not keep a programme whose months have passed", async () => {
    const s = site("past");
    web.set(s.sitemaps[0]!, map([address(7001), address(7002)]));
    web.set(address(7001), vacancy("Graduate Consultant, March 2025 Intake"));
    web.set(address(7002), vacancy("Graduate Consultant 2099"));
    await read(s);
    expect((await rows(s)).map((r) => r.externalId)).toEqual(["7002"]);
  });

  it("reads a changed page again, but not because the whole list carries today's date", async () => {
    const s = site("dates");
    const urls = [3001, 3002, 3003].map((id) => address(id));
    for (const url of urls) web.set(url, vacancy("Graduate Consultant"));
    web.set(s.sitemaps[0]!, map(urls.map((u) => `${u} ${day(0)}`)));
    await read(s);
    await db().update(postings).set({ requirements: sql`jsonb_set(${postings.requirements}, '{readOn}', to_jsonb(${day(-3)}::text))` }).where(eq(postings.board, s.board));
    await read(s);
    expect(pagesAsked()).toEqual([]);
    web.set(s.sitemaps[0]!, map([`${urls[0]} ${day(-1)}`, `${urls[1]} ${day(-9)}`, `${urls[2]} ${day(-8)}`]));
    await read(s);
    expect(pagesAsked()).toEqual([urls[0]]);
  });

  it("says when a site publishes nothing for programs, and stops asking", async () => {
    const s = site("blank");
    const urls = Array.from({ length: 30 }, (_, i) => address(4000 + i));
    for (const url of urls) web.set(url, "<html><body><div id=app></div></body></html>");
    web.set(s.sitemaps[0]!, map(urls));
    expect(await read(s)).toMatchObject({ ok: false, problem: expect.stringMatching(/for programs/), stored: 0 });
    expect(pagesAsked().length).toBeLessThan(10);
    expect(await skipped(s)).toEqual([]);
  });

  it("gets past pages without a vacancy on a site that has shown some, and tries them again soon", async () => {
    const s = site("blanks");
    web.set(s.sitemaps[0]!, map([address(9000)]));
    web.set(address(9000), vacancy("Graduate Consultant"));
    await read(s);
    const blank = Array.from({ length: 10 }, (_, i) => 9101 + i);
    web.set(s.sitemaps[0]!, map([address(9000), ...blank.map((id) => address(id))]));
    for (const id of blank) web.set(address(id), "<html><body>Something else</body></html>");
    expect(await read(s)).toMatchObject({ ok: true, read: 10, stored: 0, closed: 0 });
    expect(await read(s)).toMatchObject({ read: 0 });
    await db().update(skippedPages).set({ readOn: sql`${skippedPages.readOn} - 3` }).where(eq(skippedPages.board, s.board));
    web.set(address(9101), vacancy("Graduate Analyst"));
    expect(await read(s)).toMatchObject({ stored: 1 });
  });

  it("leaves a site alone that refuses its pages", async () => {
    const s = site("refusing");
    const urls = Array.from({ length: 10 }, (_, i) => address(5000 + i));
    for (const url of urls) web.set(url, 403);
    web.set(s.sitemaps[0]!, map(urls));
    expect(await read(s)).toMatchObject({ ok: false, problem: expect.stringMatching(/refused .*403/) });
    expect(pagesAsked()).toHaveLength(3);
  });

  it("goes on with the rest next time, starter roles first", async () => {
    const s = site("resume");
    const urls = [address(6001, "Singapore-Consultant"), address(6002), address(6003)];
    for (const url of urls) web.set(url, vacancy("Graduate Consultant"));
    web.set(s.sitemaps[0]!, map(urls));
    const slow = (async (input: string | URL | Request) => {
      if (String(input).includes("/job/")) await new Promise((done) => setTimeout(done, 700));
      return fakeFetch(input);
    }) as unknown as typeof fetch;
    asked = [];
    const { sites } = await refreshCareers({ sites: [s], until: Date.now() + 60_000, siteMs: 5500, reader: { fetch: slow, sleep: async () => {}, pauseMs: 0 } });
    expect(sites[0]!.left).toBeGreaterThan(0);
    expect(pagesAsked()[0]).toBe(address(6003));
    expect(await read(s)).toMatchObject({ left: 0 });
    expect(await rows(s)).toHaveLength(3);
  });

  it("does not take the name of an employer for a visa", async () => {
    const s = site("named", { company: "Visa" });
    const urls = [address(7001), address(7002)];
    web.set(urls[0]!, vacancy("Graduate Consultant", { description: `<p>${TEXT}</p><p>Visa requires at least 3 days in the office.</p>` }));
    web.set(urls[1]!, vacancy("Graduate Consultant", { description: `<p>${TEXT}</p><p>Visa will not provide sponsorship for this role.</p>` }));
    web.set(s.sitemaps[0]!, map(urls));
    await read(s);
    const [first, second] = await rows(s);
    expect(first!.sponsorship).toMatchObject({ status: "unknown", evidence: [] });
    expect(second!.sponsorship).toMatchObject({ status: "none", evidence: [{ excerpt: "Visa will not provide sponsorship for this role." }] });
  });

  it("is started by the scheduler only, one layer at a time", async () => {
    vi.stubEnv("CRON_SECRET", "test-secret-of-some-length");
    const call = (query: string, secret: string) => GET(new Request(`https://app.example.com/api/cron/refresh${query}`, { headers: { authorization: `Bearer ${secret}` } }));
    expect((await call("?layer=careers", "wrong")).status).toBe(401);
    expect((await call("?layer=else", "test-secret-of-some-length")).status).toBe(400);
  });
});
