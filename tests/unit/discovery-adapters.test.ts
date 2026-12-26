import { describe, expect, it, vi } from "vitest";
import { BOARDS } from "@/content/sources/boards";
import { OFFICIAL_PAGES } from "@/content/mobility";
import type { Board, FeedResult } from "@/lib/discovery/types";
import type { SourceAdapter } from "@/lib/domain/discovery";
import { MARKETS } from "@/lib/domain/mobility";
import { adapters, readBoard } from "@/server/discovery/adapters";
import { createReader, type ReaderOptions } from "@/server/discovery/http";

const board = (adapter: SourceAdapter, more: Partial<Board> = {}): Board => ({ adapter, board: "test-co", company: "Test Co", sector: null, verifiedOn: "2026-12-26", ...more });
/** Answers from a table of address parts, in order of asking. */
function served(answers: (unknown | Response)[]) {
  const asked: { url: string; headers: Headers }[] = [];
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    asked.push({ url: String(url), headers: new Headers(init?.headers) });
    const next = answers.shift();
    return next instanceof Response ? next : Response.json(next);
  }) as unknown as typeof globalThis.fetch;
  const sleep = vi.fn(async () => {});
  return { asked, sleep, reader: (more: ReaderOptions = {}) => createReader({ fetch, sleep, pauseMs: 0, ...more }) };
}
const postings = (r: FeedResult) => (r.ok ? r.postings : expect.fail(r.problem));

describe("Greenhouse", () => {
  const job = { id: 7, title: " Strategy  Analyst ", absolute_url: "https://boards.greenhouse.io/test-co/jobs/7", content: "&lt;p&gt;Work &amp;amp; learn&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Excel&lt;/li&gt;&lt;/ul&gt;", first_published: "2026-12-01T23:00:00-05:00", location: { name: "London" }, departments: [{ name: "Strategy" }], offices: [] };
  it("reads a vacancy as plain text with the feed's own date", async () => {
    const s = served([{ jobs: [job] }]);
    const result = await readBoard(board("greenhouse"), s.reader());
    expect(postings(result)[0]).toEqual({ externalId: "7", title: "Strategy Analyst", company: null, places: [{ text: "London", country: null }], employmentType: null, department: "Strategy", url: job.absolute_url, description: "Work & learn\n\n- Excel", postedOn: "2026-12-01" });
    expect(result).toMatchObject({ covers: "all" });
    expect(s.asked[0]!.headers.get("user-agent")).toBe("MasterPrepCareer/1.0 (job discovery)");
  });
  it("uses the offices when the location says nothing, and leaves an unknown date empty", async () => {
    const [p] = postings(await readBoard(board("greenhouse"), served([{ jobs: [{ ...job, first_published: null, location: { name: "Hybrid" }, offices: [{ name: "SG", location: "Singapore" }] }] }]).reader()));
    expect(p!.places.map((x) => x.text)).toEqual(["Hybrid", "Singapore"]);
    expect(p!.postedOn).toBeNull();
  });
  it("skips one odd vacancy, and then concludes nothing from what is missing", async () => {
    const result = await readBoard(board("greenhouse"), served([{ jobs: [job, { id: "x" }, { ...job, absolute_url: "javascript:alert(1)" }] }]).reader());
    expect(postings(result)).toHaveLength(1);
    expect(result).toMatchObject({ covers: null });
  });
  it("says so when the format has changed", async () => {
    expect(await readBoard(board("greenhouse"), served([{ positions: [] }]).reader())).toEqual({ ok: false, problem: expect.stringMatching(/changed its format/) });
    expect(await readBoard(board("greenhouse"), served([{ jobs: [{ id: "x" }] }]).reader())).toMatchObject({ ok: false });
  });
});

describe("Lever", () => {
  it("joins the parts of a vacancy", async () => {
    const [p] = postings(
      await readBoard(
        board("lever"),
        served([[{ id: "a1", text: "Operations Intern", hostedUrl: "https://jobs.lever.co/test-co/a1", createdAt: Date.UTC(2026, 11, 2), country: "ID", categories: { allLocations: ["Jakarta", "Singapore"], commitment: "Internship", department: "Ops", team: "Fleet" }, description: "<p>Hello</p>", lists: [{ text: "You need", content: "<li>SQL</li>" }], additional: "<p>We cannot sponsor visas.</p>" }]]).reader(),
      ),
    );
    expect(p).toMatchObject({ places: [{ text: "Jakarta", country: "ID" }, { text: "Singapore", country: null }], employmentType: "Internship", department: "Ops, Fleet", postedOn: "2026-12-02" });
    expect(p!.description).toBe("Hello\n\nYou need\n\n- SQL\n\nWe cannot sponsor visas.");
  });
});

describe("Ashby", () => {
  it("reads every location and leaves out unlisted vacancies", async () => {
    const job = { id: "b1", title: "Finance Analyst", jobUrl: "https://jobs.ashbyhq.com/test-co/b1", descriptionHtml: "<p>Hi</p>", publishedAt: "2026-12-03T01:00:00Z", employmentType: "FullTime", department: "Finance", team: "Finance", location: "London", address: { postalAddress: { addressCountry: "United Kingdom" } }, secondaryLocations: [{ location: "Berlin", address: null }], isListed: true };
    const list = postings(await readBoard(board("ashby"), served([{ jobs: [job, { ...job, id: "b2", isListed: false }] }]).reader()));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ employmentType: "Full time", department: "Finance", postedOn: "2026-12-03", places: [{ text: "London", country: "United Kingdom" }, { text: "Berlin", country: null }] });
  });
});

describe("SmartRecruiters", () => {
  const job = (id: string, more = {}) => ({ id, name: "Junior Consultant", releasedDate: "2026-12-04T00:00:00Z", location: { fullLocation: "London, , United Kingdom", country: "gb" }, typeOfEmployment: { label: "Full-time" }, department: {}, function: { label: "Consulting" }, ...more });
  it("reads page after page, then one text at a time", async () => {
    const s = served([{ totalFound: 101, content: Array.from({ length: 100 }, (_, i) => job(`c${i}`)) }, { totalFound: 101, content: [job("c100")] }, { jobAd: { sections: { jobDescription: { title: "Job", text: "<p>Text</p>" }, videos: { urls: [] } } } }]);
    const reader = s.reader();
    const list = postings(await readBoard(board("smartrecruiters"), reader));
    expect(list).toHaveLength(101);
    expect(list[0]).toMatchObject({ description: null, department: "Consulting", places: [{ text: "London, United Kingdom", country: "gb" }], url: "https://jobs.smartrecruiters.com/test-co/c0" });
    expect(await adapters.smartrecruiters.describe!(board("smartrecruiters"), list[0]!, reader)).toBe("Job\n\nText");
    expect(s.asked[1]!.url).toContain("offset=100");
  });
  it("concludes nothing from a list that is shorter than it says", async () => {
    expect(await readBoard(board("smartrecruiters"), served([{ totalFound: 2, content: [job("a")] }]).reader())).toMatchObject({ covers: null });
    expect(await readBoard(board("smartrecruiters"), served([{ totalFound: 150, content: [job("a")] }, { totalFound: 150, content: [job("b")] }]).reader())).toMatchObject({ covers: null });
    expect(await readBoard(board("smartrecruiters"), served([{ totalFound: 1, content: [job("a")] }]).reader())).toMatchObject({ covers: "all" });
  });
  it("asks for chosen countries only", async () => {
    const s = served([{ totalFound: 1, content: [job("a")] }, { totalFound: 0, content: [] }]);
    await readBoard(board("smartrecruiters", { only: ["GB", "ID"] }), s.reader());
    expect(s.asked.map((a) => new URL(a.url).searchParams.get("country"))).toEqual(["gb", "id"]);
  });
  it("leaves out events and vacancies that are not advertised", async () => {
    const marked = (fieldLabel: string, valueLabel: string) => ({ customField: [{ fieldLabel, valueLabel }] });
    const s = served([{ totalFound: 3, content: [job("a"), job("b", marked("Type", "Event")), job("c", marked("Post job to", "Private link only"))] }]);
    expect(postings(await readBoard(board("smartrecruiters"), s.reader())).map((p) => p.externalId)).toEqual(["a"]);
  });
  it("does not take an empty answer for an employer without vacancies", async () => {
    expect(await readBoard(board("smartrecruiters"), served([{ totalFound: 0, content: [] }]).reader())).toMatchObject({ ok: false });
  });
});

describe("Arbeitnow", () => {
  it("keeps the employer's name and its own link, and knows how far back it has read", async () => {
    const job = (slug: string, day: number) => ({ slug, company_name: "Beispiel GmbH", title: "Trainee Strategy", description: "<p>Hi</p>", url: `https://www.arbeitnow.com/jobs/${slug}`, location: "Berlin", tags: ["Strategy"], job_types: [], created_at: Date.UTC(2026, 11, day) / 1000 });
    const result = await readBoard(board("arbeitnow"), served([{ data: [job("a", 20)] }, { data: [job("b", 12)] }, { data: [] }]).reader());
    expect(postings(result)[0]).toMatchObject({ company: "Beispiel GmbH", url: "https://www.arbeitnow.com/jobs/a", postedOn: "2026-12-20", employmentType: null });
    expect(result).toMatchObject({ covers: "2026-12-12" });
  });
});

describe("reading politely", () => {
  const ok = () => Response.json({ jobs: [] });
  it("tries once more after a server error and gives up after the second", async () => {
    expect(await readBoard(board("greenhouse"), served([new Response("", { status: 503 }), ok()]).reader())).toMatchObject({ ok: true });
    const s = served([new Response("", { status: 503 }), new Response("", { status: 502 }), ok()]);
    expect(await readBoard(board("greenhouse"), s.reader())).toEqual({ ok: false, problem: "The source had a problem of its own (code 502)." });
    expect(s.asked).toHaveLength(2);
  });
  it("waits as long as it is asked to, but not for ever", async () => {
    const s = served([new Response("", { status: 429, headers: { "retry-after": "7" } }), ok()]);
    expect(await readBoard(board("greenhouse"), s.reader())).toMatchObject({ ok: true });
    expect(s.sleep).toHaveBeenCalledWith(7000);
    const long = served([new Response("", { status: 429, headers: { "retry-after": "3600" } }), ok()]);
    expect(await readBoard(board("greenhouse"), long.reader())).toEqual({ ok: false, problem: "The source asked us to slow down." });
    expect(long.asked).toHaveLength(1);
  });
  it("does not try again when the board is gone or refuses", async () => {
    for (const status of [404, 403]) {
      const s = served([new Response("", { status }), ok()]);
      expect(await readBoard(board("greenhouse"), s.reader())).toMatchObject({ ok: false });
      expect(s.asked).toHaveLength(1);
    }
  });
  it("stops at the size limit, at the end of its time, and at text that is not JSON", async () => {
    expect(await readBoard(board("greenhouse"), served([{ jobs: ["x".repeat(500)] }]).reader({ maxBytes: 100 }))).toEqual({ ok: false, problem: "The answer was too large to read." });
    expect(await readBoard(board("greenhouse"), served([ok()]).reader({ until: Date.now() }))).toMatchObject({ ok: false, problem: expect.stringMatching(/no time left/) });
    expect(await readBoard(board("greenhouse"), served([new Response("<html>")]).reader())).toMatchObject({ ok: false });
  });
  it("sends one request at a time with a pause between", async () => {
    let open = 0;
    let most = 0;
    const fetch = (async () => {
      most = Math.max(most, ++open);
      await new Promise((done) => setTimeout(done, 5));
      open--;
      return Response.json({});
    }) as unknown as typeof globalThis.fetch;
    const sleep = vi.fn(async () => {});
    const reader = createReader({ fetch, sleep, pauseMs: 400 });
    await Promise.all([reader.json("https://a.test/1"), reader.json("https://a.test/2"), reader.json("https://a.test/3")]);
    expect(most).toBe(1);
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});

describe("the lists kept in the code", () => {
  it("has forty or more employers, each once, with the day it was tested", () => {
    expect(new Set(BOARDS.map((b) => b.company)).size).toBeGreaterThanOrEqual(40);
    expect(new Set(BOARDS.map((b) => `${b.adapter}/${b.board}`)).size).toBe(BOARDS.length);
    expect(BOARDS.every((b) => /^20\d\d-\d\d-\d\d$/.test(b.verifiedOn) && !/linkedin|indeed|glassdoor|glints|jobstreet/i.test(b.company))).toBe(true);
  });
  it("describes official pages without figures", () => {
    for (const page of OFFICIAL_PAGES) {
      expect(page.country in MARKETS).toBe(true);
      expect(page.url).toMatch(/^https:/);
      expect(page.description).not.toMatch(/\d/);
    }
  });
});
