import http from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq, gte, inArray, like, notLike } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ FIRECRAWL_API_KEY: "not-a-real-key" as string | undefined, FIRECRAWL_BASE_URL: "", SEARCH_DAILY_LIMIT: 20 }));
vi.mock("@/lib/env", async (original) => {
  const real = (await original()) as { env: () => object };
  return { env: () => ({ ...real.env(), ...settings }) };
});
const { db, jobs, postings, profiles, syncLog } = await import("@/db");
const { NO_FILTERS } = await import("@/lib/domain/discovery");
const { consolidate } = await import("@/server/discovery/consolidate");
const { dismissPosting, fillExcerpts, savePosting } = await import("@/server/discovery/core");
const { createReader } = await import("@/server/discovery/http");
const { listRecommendations } = await import("@/server/discovery/queries");
const { closeOldLeads, ingest, recheckPages } = await import("@/server/discovery/search/ingest");
const { claimPerson } = await import("@/server/discovery/search/budget");
const { runSearches, searchFor } = await import("@/server/discovery/search/run");
const { GET } = await import("@/app/api/cron/search/route");
const { createTestUser, describeDb } = await import("./helpers");
type CurrentUser = import("@/lib/auth/user").CurrentUser;
type Filters = import("@/lib/domain/discovery").RecommendationFilters;

const run = crypto.randomUUID().slice(0, 8);
const company = `test-${run} Contoso`;
let last = Number(Date.now().toString().slice(-9)) * 10;
const linkedin = (title: string, { excerpt = "", host = "sg", employer = company }: { excerpt?: string; host?: string; employer?: string } = {}) => {
  const id = String(++last);
  const slug = `${title} at ${employer}`.toLowerCase().replace(/[^a-z\d]+/g, "-");
  return { id, url: `https://${host}.linkedin.com/jobs/view/${slug}-${id}?trk=x`, title: `${title} at ${employer}`, description: excerpt };
};
type Web = { url: string; title: string; description: string };
const found = (list: Web[]) => list.map(({ url, title, description }) => ({ url, title, excerpt: description }));

/** The search index of this test. Each search takes the next answer, and the last one stays. */
let answers: { status: number; web?: Web[]; body?: string }[] = [];
let asked: { query: string; tbs?: string }[] = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    asked.push(JSON.parse(body));
    const answer = answers.length > 1 ? answers.shift()! : answers[0]!;
    res.writeHead(answer.status, { "content-type": "application/json" }).end(answer.body ?? JSON.stringify({ success: true, creditsUsed: 2, data: { web: answer.web ?? [] } }));
  });
});

const pages = new Map<string, string>();
const fetched: string[] = [];
const reader = () =>
  createReader({
    pauseMs: 0,
    sleep: async () => {},
    until: Date.now() + 60_000,
    fetch: (async (url: string) => {
      fetched.push(String(url));
      const page = pages.get(String(url));
      return new Response(page ?? "", { status: page === undefined ? 404 : 200 });
    }) as unknown as typeof fetch,
  });
const jobPage = (more: object = {}) =>
  `<html><head><title>Job</title><script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: `Graduate Consultant ${run}`, hiringOrganization: { name: company }, jobLocation: { "@type": "Place", address: { addressLocality: "Singapore", addressCountry: "SG" } }, datePosted: "2026-12-20", employmentType: "FULL_TIME", description: `<p>${"Work with clients on strategy. ".repeat(10)} We cannot sponsor visas.</p>`, ...more })}</script></head><body></body></html>`;

const queries = (...names: string[]) => names.map((n) => ({ query: `site:sg.linkedin.com/jobs/view test-${run} ${n}`, within: "month" as const }));
const logOf = (name: string) => db().select().from(syncLog).where(and(eq(syncLog.adapter, "search"), like(syncLog.board, `%test-${run} ${name}%`)));
const mine = () => db().select().from(postings).where(like(postings.company, `test-${run}%`));
const usedToday = () => db().$count(syncLog, and(eq(syncLog.adapter, "search"), notLike(syncLog.board, "person:%"), gte(syncLog.createdAt, new Date(Date.now() - 86_400_000))));
const until = () => Date.now() + 60_000;

describeDb("the search index", () => {
  let first: CurrentUser;
  let second: CurrentUser;
  const cleanups: (() => Promise<unknown>)[] = [];
  const started = new Date(Date.now() - 1000);
  const person = async (): Promise<CurrentUser> => {
    const user = await createTestUser();
    cleanups.push(user.cleanup);
    const [profile] = await db().update(profiles).set({ targetRoles: ["Consultant"], targetCountries: ["SG"], experienceYears: 0, graduationMonth: "2027-08", workAuthorizations: [{ country: "Singapore", status: "needs_sponsorship" }] }).where(eq(profiles.userId, user.id)).returning();
    return { id: user.id, email: "test@example.com", profile: profile! };
  };
  const list = async (who: CurrentUser, more: Partial<Filters> = {}) => listRecommendations(who, { ...NO_FILTERS, company: `test-${run}`, ...more });
  beforeAll(async () => {
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    settings.FIRECRAWL_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    [first, second] = await Promise.all([person(), person()]);
  });
  beforeEach(() => {
    answers = [{ status: 200 }];
    asked = [];
    fetched.length = 0;
    pages.clear();
    settings.FIRECRAWL_API_KEY = "not-a-real-key";
    settings.SEARCH_DAILY_LIMIT = 100_000;
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await db().delete(postings).where(like(postings.company, `test-${run}%`));
  });
  afterAll(async () => {
    await new Promise((done) => server.close(done));
    await Promise.all(cleanups.map((c) => c()));
    await db().delete(postings).where(like(postings.company, `test-${run}%`));
    await db().delete(syncLog).where(and(eq(syncLog.adapter, "search"), like(syncLog.board, `%test-${run}%`)));
  });

  it("stores leads as unverified excerpts, logs each search, and requests no page of a job board", async () => {
    const lead = linkedin(`Graduate Consultant ${run}`, { excerpt: `Apply for Graduate Consultant ${run} at ${company} in Singapore, Singapore. Full-time Entry level role.` });
    answers = [{ status: 200, web: [lead, linkedin("Senior Director"), { url: "https://sg.linkedin.com/jobs/consulting-jobs", title: "Jobs", description: "" }, { url: "https://blog.example.com/x", title: "Advice", description: "" }] }];
    const result = await runSearches(queries("one"), { until: until(), reader: reader() });
    expect(result).toMatchObject({ searched: 1, failed: 0, found: 4, kept: 1, added: 1, verified: 0, stopped: null });
    expect(asked).toEqual([expect.objectContaining({ tbs: "qdr:m", limit: 10 })]);
    expect(fetched).toEqual([]);
    const [row] = await mine();
    expect(row).toMatchObject({ adapter: "search", board: "linkedin", externalId: lead.id, platform: "linkedin", via: "search", textKind: "snippet", verification: "unverified", verifiedAt: null, applyUrl: null, postedOn: null, countries: ["SG"], company, location: "Singapore, Singapore", url: lead.url.split("?")[0], sponsorship: { status: "unknown" } });
    expect(await logOf("one")).toEqual([expect.objectContaining({ ok: true, problem: null, listed: 4, stored: 1 })]);

    answers = [{ status: 200, web: [lead] }];
    expect(await runSearches(queries("again"), { until: until(), reader: reader() })).toMatchObject({ kept: 1, added: 0 });
    expect((await mine())[0]!.lastSeenAt.getTime()).toBeGreaterThan(row!.lastSeenAt.getTime());
    answers = [{ status: 200, web: [{ ...lead, description: "No longer accepting applications." }] }];
    expect(await runSearches(queries("closed"), { until: until(), reader: reader() })).toMatchObject({ kept: 0, closed: 1 });
    expect((await mine())[0]!.closedAt).not.toBeNull();
  });

  it("goes on after one failure, stops after two, and at once when the key is refused", async () => {
    answers = [{ status: 500, body: "{}" }, { status: 200, web: [linkedin(`Graduate Analyst ${run}`)] }];
    expect(await runSearches(queries("f1", "f2"), { until: until(), reader: reader() })).toMatchObject({ searched: 2, failed: 1, kept: 1, stopped: null });
    expect(await logOf("f1")).toEqual([expect.objectContaining({ ok: false, problem: expect.stringMatching(/could not be reached/) })]);
    answers = [{ status: 500, body: "{}" }];
    expect(await runSearches(queries("g1", "g2", "g3"), { until: until(), reader: reader() })).toMatchObject({ searched: 2, failed: 2, stopped: expect.any(String) });
    for (const status of [401, 402, 429]) {
      answers = [{ status, body: "{}" }];
      const result = await runSearches(queries(`h${status}`, "never"), { until: until(), reader: reader() });
      expect(result).toMatchObject({ searched: 1, failed: 1 });
      expect(JSON.stringify([result, await logOf(`h${status}`)])).not.toContain("not-a-real-key");
    }
    expect(await logOf("never")).toEqual([]);
    settings.FIRECRAWL_API_KEY = undefined;
    asked = [];
    expect(await runSearches(queries("nokey"), { until: until(), reader: reader() })).toMatchObject({ searched: 0, stopped: "The search index has no key yet." });
    expect(asked).toEqual([]);
    expect(await logOf("nokey")).toEqual([]);
  });

  it("never passes the limit of the day, also when several runs start at once", async () => {
    settings.SEARCH_DAILY_LIMIT = (await usedToday()) + 3;
    const runs = await Promise.all([1, 2, 3, 4, 5].map((n) => runSearches(queries(`l${n}a`, `l${n}b`), { until: until(), reader: reader() })));
    expect(asked.length).toBeLessThanOrEqual(3);
    expect(asked.length).toBeGreaterThan(0);
    expect(runs.some((r) => /used up/.test(r.stopped ?? ""))).toBe(true);
  });

  it("reads an employer's own page where the site allows it, and lets it lead", async () => {
    const site = "https://test.wd3.myworkdayjobs.com";
    const url = `${site}/en-US/Careers/job/Graduate-Consultant-${run}_JR1`;
    pages.set(url, jobPage());
    pages.set(`${site}/robots.txt`, "User-agent: *\nDisallow: /private/\nAllow: /");
    const lead = linkedin(`Graduate Consultant ${run}`);
    const report = await ingest([{ query: "x", results: found([lead, { url: `${url}?utm_source=x`, title: "Graduate Consultant", description: "" }, { url: "https://unknown-site.example/job/1", title: "Analyst", description: "" }]) }], { reader: reader() });
    expect(report).toMatchObject({ kept: 2, verified: 1, dropped: { elsewhere: 1 } });
    expect(fetched).toEqual([`${site}/robots.txt`, url]);
    await consolidate(report.ids);
    const rows = await mine();
    const own = rows.find((r) => r.platform === "workday")!;
    expect(own).toMatchObject({ verification: "verified", textKind: "full", applyUrl: url, postedOn: "2026-12-20", employmentType: "Full-time", sponsorship: { status: "none" }, duplicateOf: null });
    expect(rows.find((r) => r.platform === "linkedin")).toMatchObject({ duplicateOf: own.id });

    const page = await list(first, { platforms: ["linkedin"] });
    expect(page.items).toEqual([expect.objectContaining({ posting: expect.objectContaining({ id: own.id, verification: "verified" }), alsoOn: [expect.objectContaining({ platform: "linkedin" })] })]);
    expect((await list(first, { platforms: ["glints"] })).total).toBe(0);
    expect((await list(first, { sponsorship: ["none"] })).total).toBe(1);
    expect((await list(first, { sponsorship: ["confirmed", "unknown"] })).total).toBe(0);

    // Read again after some days: the page is gone, so the lead stands alone and says so.
    await db().update(postings).set({ verifiedAt: new Date(Date.now() - 8 * 86_400_000) }).where(eq(postings.id, own.id));
    pages.delete(url);
    await consolidate((await recheckPages(reader())).closed);
    const after = await list(first);
    expect(after.items[0]).toMatchObject({ posting: { platform: "linkedin", verification: "unverified" }, alsoOn: [] });
    expect(after.items[0]!.reasons.join(" ")).toMatch(/no longer open/);
  });

  it("leaves a site alone that forbids programs", async () => {
    const site = "https://test.wd3.myworkdayjobs.com";
    pages.set(`${site}/robots.txt`, "User-agent: *\nDisallow: /en-US/");
    expect(await ingest([{ query: "x", results: [{ url: `${site}/en-US/job/1`, title: "Analyst", excerpt: "" }] }], { reader: reader() })).toMatchObject({ kept: 0, dropped: { refused: 1 } });
    expect(fetched).toEqual([`${site}/robots.txt`]);
  });

  it("keeps marks with the vacancy when another record takes the lead, for one person only", async () => {
    const lead = linkedin(`Graduate Consultant ${run}`, { excerpt: "Work with clients." });
    const other = linkedin(`Junior Consultant ${run}`);
    await consolidate((await ingest([{ query: "x", results: found([lead, other]) }])).ids);
    const byTitle = async (title: string) => (await mine()).find((r) => r.title.startsWith(title) && r.adapter === "search")!;
    const jobId = await savePosting(first.id, (await byTitle("Graduate")).id);
    await dismissPosting(first.id, (await byTitle("Junior")).id);
    expect((await list(first)).items.map((r) => r.savedJobId)).toEqual([jobId]);
    expect((await list(second)).items.map((r) => r.savedJobId)).toEqual([null, null]);
    const [job] = await db().select().from(jobs).where(eq(jobs.id, jobId));
    expect(job).toMatchObject({ url: lead.url.split("?")[0], description: "Work with clients.", deadline: null });

    // The employer's feed names both now, under a slightly different company name.
    const feed = await db()
      .insert(postings)
      .values(["Graduate", "Junior"].map((t, i) => ({ adapter: "greenhouse" as const, platform: "greenhouse" as const, board: `test-${run}`, externalId: `${t}${i}`, title: `${t} Consultant ${run}`, company: `${company} Pte. Ltd.`, location: "Singapore", countries: ["SG"], url: `https://example.com/${run}/${t}`, applyUrl: `https://example.com/${run}/${t}/apply`, employmentType: "Full-time", deadline: "2099-01-31", description: "Work with clients every day.", sponsorship: { status: "unknown" as const, evidence: [] }, dedupeKey: `${run}${t}` })))
      .returning({ id: postings.id, title: postings.title });
    await consolidate(feed.map((f) => f.id));
    const page = await list(first);
    expect(page.items).toEqual([expect.objectContaining({ savedJobId: jobId, posting: expect.objectContaining({ platform: "greenhouse" }) })]);
    expect((await list(second)).total).toBe(2);
    expect(await savePosting(first.id, feed[0]!.id)).toBe(jobId);
    const theirs = await savePosting(second.id, (await byTitle("Graduate")).id);
    const [saved] = await db().select().from(jobs).where(eq(jobs.id, theirs));
    expect(saved).toMatchObject({ userId: second.id, url: `https://example.com/${run}/Graduate/apply`, employmentType: "Full-time", deadline: "2099-01-31", description: "Work with clients every day.", postingId: feed[0]!.id });

    // The feed closes them. The leads stand alone again, and so do the marks.
    await db().update(postings).set({ closedAt: new Date() }).where(inArray(postings.id, feed.map((f) => f.id)));
    await consolidate(feed.map((f) => f.id));
    expect((await list(first)).items).toEqual([expect.objectContaining({ savedJobId: jobId, posting: expect.objectContaining({ platform: "linkedin" }) })]);
    expect((await list(second)).items.map((r) => r.savedJobId).sort()).toEqual([theirs, null].sort());
  });

  it("filters by words, company, place, graduation and deadline, and sorts", async () => {
    const base = { adapter: "greenhouse" as const, platform: "greenhouse" as const, board: `test-${run}`, company, countries: ["SG"], description: "Text.", dedupeKey: run, sponsorship: { status: "unknown" as const, evidence: [] } };
    const requirements = (graduation: { text: string; quote: string } | null) => ({ skills: [], languages: [], degree: null, graduation, minYears: null, workAuthorization: null, sponsorship: null }) as never;
    await db().insert(postings).values([
      { ...base, externalId: "f1", title: "Junior Accounting Assistant", location: "Jurong, Singapore", url: "https://example.com/f1", postedOn: "2026-12-26" },
      { ...base, externalId: "f2", title: "Graduate Consultant", location: "Singapore", url: "https://example.com/f2", postedOn: "2026-12-01", requirements: requirements({ text: "Graduating from 2025-01 until 2025-12", quote: "graduating in 2025" }) },
      { ...base, externalId: "f3", title: "Junior Consultant", location: "Singapore", url: "https://example.com/f3", postedOn: "2026-12-02", deadline: "2020-01-01" },
      { ...base, externalId: "f4", title: "Consulting Analyst", location: "Kuala Lumpur", countries: ["MY"], url: "https://example.com/f4", postedOn: "2026-12-03", deadline: "2099-01-01" },
    ]);
    const titles = async (more: Partial<Filters>) => (await list(first, more)).items.map((r) => r.posting.title);
    expect((await titles({})).sort()).toEqual(["Consulting Analyst", "Graduate Consultant", "Junior Accounting Assistant"]);
    expect(await titles({ group: "unverified" })).toEqual(["Consulting Analyst", "Junior Accounting Assistant"].sort((a) => (a.startsWith("C") ? -1 : 1)));
    expect(await titles({ group: "unverified", sort: "newest" })).toEqual(["Junior Accounting Assistant", "Consulting Analyst"]);
    expect(await titles({ q: "consult anal" })).toEqual(["Consulting Analyst"]);
    expect(await titles({ place: "jurong" })).toEqual(["Junior Accounting Assistant"]);
    expect(await titles({ place: "Malaysia" })).toEqual(["Consulting Analyst"]);
    expect(await titles({ company: "nobody" })).toEqual([]);
    expect((await titles({ graduation: "fits" })).sort()).toEqual(["Consulting Analyst", "Junior Accounting Assistant"]);
    expect((await list(first, { q: "graduate" })).items[0]).toMatchObject({ group: "excluded", graduation: { verdict: "does_not_fit", quote: "graduating in 2025" } });
  });

  it("puts a verified record before an excerpt with the same title", async () => {
    await ingest([{ query: "x", results: found([linkedin("Graduate Consultant")]) }]);
    await db().insert(postings).values({ adapter: "greenhouse", platform: "greenhouse", board: `test-${run}`, externalId: "v", title: "Graduate Consultant Trainee", company, location: "Singapore", countries: ["SG"], url: "https://example.com/v", postedOn: "2026-01-01", description: "Text.", dedupeKey: run, sponsorship: { status: "unknown", evidence: [] } });
    const page = await list(first);
    expect(page.items.map((r) => [r.relevance, r.posting.verification])).toEqual([[100, "verified"], [80, "unverified"]]);
    expect(page.items[1]!.reasons.join(" ")).toMatch(/Only a short excerpt/);
  });

  const own = (key: string, more: object = {}) => ({ adapter: "careers" as const, platform: "company" as const, via: "sitemap" as const, textKind: "full" as const, verification: "verified" as const, verifiedAt: new Date(), board: `test-${run}`, externalId: key, title: "Intern, Finance", company, location: "Capital Tower, Singapore", countries: ["SG"], url: `https://example.com/${run}/${key}`, postedOn: "2026-12-20", description: `Text of ${key}.`, dedupeKey: `${run}-finance`, sponsorship: { status: "unknown" as const, evidence: [] }, ...more });
  const keyed = (textKey: string) => ({ requirements: { skills: [], languages: [], degree: null, graduation: null, minYears: null, workAuthorization: null, sponsorship: null, textKey } as never });

  it("joins one role in several cities, never two roles with one title", async () => {
    const [a, b, c] = await db()
      .insert(postings)
      .values([own("a", keyed("0000000000000000")), own("b", { ...keyed("0000000000000001"), location: "Bristol, Singapore", dedupeKey: `${run}-b`, postedOn: "2026-12-19" }), own("c", { ...keyed("ffffffffffffffff"), postedOn: "2026-12-18" })])
      .returning({ id: postings.id });
    const page = await list(first, { sort: "newest" });
    expect(page.total).toBe(2);
    expect(page.items.map((r) => [r.posting.id, r.posting.location, r.otherPlaces])).toEqual([
      [a!.id, "Capital Tower, Singapore", [{ place: "Bristol, Singapore", url: `https://example.com/${run}/b` }]],
      [c!.id, "Capital Tower, Singapore", []],
    ]);
    // The one with another text is saved as itself, not as the first.
    const jobA = await savePosting(first.id, a!.id);
    const jobC = await savePosting(first.id, c!.id);
    expect(jobC).not.toBe(jobA);
    expect((await db().select().from(jobs).where(eq(jobs.id, jobC)))[0]).toMatchObject({ description: "Text of c.", url: `https://example.com/${run}/c` });
    await dismissPosting(second.id, b!.id);
    expect((await list(second)).items.map((r) => r.posting.id)).toEqual([c!.id]);
  });

  it("puts the employer's text into a job that was saved from an excerpt, and leaves pasted text alone", async () => {
    const leads = [linkedin("Intern, Finance", { excerpt: "Work with the finance team in Capital Tower, Singapore." })];
    await consolidate((await ingest([{ query: "x", results: found(leads) }])).ids);
    const lead = (await mine())[0]!;
    const [mineId, theirsId] = [await savePosting(first.id, lead.id), await savePosting(second.id, lead.id)];
    await db().update(jobs).set({ description: "The text I pasted.", source: "text" }).where(eq(jobs.id, theirsId));
    const [full] = await db().insert(postings).values(own("full", { location: lead.location, deadline: "2099-01-31", description: `At least 3 years of experience required. ${"You will prepare reports. ".repeat(20)}` })).returning({ id: postings.id });
    await consolidate([full!.id]);
    expect((await db().select().from(postings).where(eq(postings.id, lead.id)))[0]!.duplicateOf).toBe(full!.id);
    await fillExcerpts();
    const [job] = await db().select().from(jobs).where(eq(jobs.id, mineId));
    expect(job).toMatchObject({ deadline: "2099-01-31", description: expect.stringMatching(/^At least 3 years/), requirements: { minYears: { years: 3 } } });
    expect((await db().select().from(jobs).where(eq(jobs.id, theirsId)))[0]).toMatchObject({ description: "The text I pasted." });
  });

  it("drops a site that repeats an employer's vacancy under its own name", async () => {
    await db().insert(postings).values(own("orig", { title: `Global Markets Strategic Analytics Graduate Programme ${run}` }));
    const copy = linkedin(`Global Markets Strategic Analytics Graduate Programme ${run}`, { employer: `test-${run} Repeater` });
    const same = linkedin(`Global Markets Strategic Analytics Graduate Programme ${run}`);
    expect(await ingest([{ query: "x", results: found([copy, same]) }])).toMatchObject({ kept: 1, dropped: { no_employer: 1 } });
  });

  it("finds a short name as a whole word only", async () => {
    await db().insert(postings).values([own("k", { title: `Analyst ${run}`, company: `${company} Kearney` }), own("e", { title: `Analyst ${run}`, company: `${company} EY` })]);
    expect((await list(first, { company: "EY", q: run })).items.map((r) => r.posting.company)).toEqual([`${company} EY`]);
    expect((await list(first, { company: "kearn", q: run })).total).toBe(1);
  });

  it("leaves half of the searches to the daily plan, however many people ask", async () => {
    const people = await db().$count(syncLog, and(eq(syncLog.adapter, "search"), like(syncLog.board, "person:%"), gte(syncLog.createdAt, new Date(Date.now() - 86_400_000))));
    // Half of these, at three for each request, is one request more than people have made.
    settings.SEARCH_DAILY_LIMIT = (people + 1) * 6;
    const before = new Date();
    const id = await claimPerson(crypto.randomUUID());
    expect(id).not.toBeNull();
    expect(await claimPerson(crypto.randomUUID())).toBeNull();
    await db().delete(syncLog).where(and(eq(syncLog.id, id!), gte(syncLog.createdAt, new Date(before.getTime() - 60_000))));
  });

  it("hides a lead after three weeks and closes it after 45 days", async () => {
    await ingest([{ query: "x", results: found([linkedin(`Graduate Analyst ${run}`)]) }]);
    expect((await list(first)).total).toBe(1);
    const age = (days: number) => db().update(postings).set({ lastSeenAt: new Date(Date.now() - days * 86_400_000) }).where(like(postings.company, `test-${run}%`));
    await age(22);
    expect((await list(first)).total).toBe(0);
    await closeOldLeads();
    expect((await mine())[0]!.closedAt).toBeNull();
    await age(46);
    await closeOldLeads();
    expect((await mine())[0]!.closedAt).not.toBeNull();
  });

  it("searches one person's own words, a few times a day, and counts a try that failed", async () => {
    const input = { role: `test-${run} analyst`, country: "SG" };
    answers = [{ status: 401, body: "{}" }];
    expect(await searchFor(first, input, { reader: reader() })).toMatchObject({ status: "failed", message: expect.not.stringContaining("not-a-real-key") });
    answers = [{ status: 200, web: [linkedin(`Graduate Analyst ${run}`)] }];
    const results = [];
    for (let i = 0; i < 3; i++) results.push(await searchFor(first, input, { reader: reader() }));
    expect(results.map((r) => r.status)).toEqual(["done", "done", "limited"]);
    expect(results[0]).toEqual({ status: "done", found: 1, added: 1 });
    expect((await searchFor(second, input, { reader: reader() })).status).toBe("done");
    expect(asked[1]!.query).toBe(`site:sg.linkedin.com/jobs/view test-${run} analyst Singapore`);
    // The log says nothing about who asked.
    const marks = await db().select().from(syncLog).where(and(eq(syncLog.adapter, "search"), like(syncLog.board, "person:%"), gte(syncLog.createdAt, started)));
    expect(JSON.stringify(marks)).not.toContain(first.id);
    await db().delete(syncLog).where(inArray(syncLog.id, marks.map((m) => m.id)));
    settings.FIRECRAWL_API_KEY = undefined;
    expect(await searchFor(first, input)).toMatchObject({ status: "unconfigured" });
    settings.FIRECRAWL_API_KEY = "not-a-real-key";
    settings.SEARCH_DAILY_LIMIT = 0;
    expect(await searchFor(second, input)).toMatchObject({ status: "limited" });
  }, 120_000);

  it("guards the scheduled address, checks the key, and makes the day's searches", async () => {
    const call = (path: string, authorization?: string) => GET(new Request(`https://app.test/api/cron/search${path}`, { headers: authorization ? { authorization } : {} }));
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("", "Bearer ")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "a-test-secret");
    expect((await call("")).status).toBe(401);
    expect((await call("?check=1", "Bearer wrong")).status).toBe(401);
    expect(asked).toEqual([]);

    const since = new Date();
    answers = [{ status: 200, web: [linkedin(`Graduate Analyst ${run}`)] }];
    expect(await (await call("?check=1", "Bearer a-test-secret")).json()).toMatchObject({ ok: true, found: 1, creditsUsed: 2 });
    expect(asked).toHaveLength(1);
    settings.SEARCH_DAILY_LIMIT = (await usedToday()) + 4;
    asked = [];
    const body = (await (await call("", "Bearer a-test-secret")).json()) as { planned: number; searched: number; kept: number };
    expect(body.planned).toBeGreaterThan(0);
    expect(body).toMatchObject({ searched: body.planned, kept: 1, failed: 0 });
    expect(asked).toHaveLength(body.planned);
    expect(asked.length).toBeLessThanOrEqual(4);
    await db().delete(syncLog).where(and(eq(syncLog.adapter, "search"), gte(syncLog.createdAt, since), inArray(syncLog.board, [...asked.map((a) => a.query), "site:linkedin.com/jobs/view graduate consultant Singapore 2027"])));
  }, 60_000);
});
