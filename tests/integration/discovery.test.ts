import { and, eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/refresh/route";
import { careerFacts, db, dismissedPostings, jobFits, jobs, postings, profiles, sourceChecks, syncLog } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import type { Board } from "@/lib/discovery/types";
import type { RecommendationFilters } from "@/lib/domain/discovery";
import { UserError } from "@/lib/errors";
import { consolidate } from "@/server/discovery/consolidate";
import { dismissPosting, savePosting } from "@/server/discovery/core";
import { listRecommendations } from "@/server/discovery/queries";
import { refreshSources, requestRefresh } from "@/server/discovery/refresh";
import { createTestUser, describeDb } from "./helpers";
import { NO_FILTERS } from "@/lib/domain/discovery";

const run = crypto.randomUUID().slice(0, 8);
const board = (name: string, more: Partial<Board> = {}): Board => ({ adapter: "greenhouse", board: `test-${run}-${name}`, company: `Testco ${run}`, sector: "consulting", verifiedOn: "2026-12-26", ...more });
const job = (id: number, more: Record<string, unknown> = {}) => ({ id, title: `Graduate Consultant ${run}`, absolute_url: `https://example.com/${run}/${id}`, content: "<p>Work with clients.</p>", first_published: "2026-12-20T00:00:00Z", location: { name: "London" }, departments: [], offices: [], ...more });

/** Each address answers with what the test puts here. A missing one is a server error. */
const feeds = new Map<string, unknown>();
const asked: string[] = [];
const fakeFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  asked.push(url);
  const key = [...feeds.keys()].find((k) => url.includes(k));
  const answer = key && feeds.get(key);
  return typeof answer === "string" ? new Response(answer) : answer ? Response.json(answer) : new Response("", { status: 500 });
}) as unknown as typeof fetch;
const reader = { fetch: fakeFetch, sleep: async () => {}, pauseMs: 0 };
const refresh = (boards: Board[], ms = 60_000) => refreshSources({ boards, until: Date.now() + ms, reader });
const rowsOf = (b: Board) => db().select().from(postings).where(and(eq(postings.adapter, b.adapter), eq(postings.board, b.board))).orderBy(postings.externalId);
const checkOf = async (b: Board) => (await db().select().from(sourceChecks).where(and(eq(sourceChecks.adapter, b.adapter), eq(sourceChecks.board, b.board))))[0];
const all: RecommendationFilters = { ...NO_FILTERS, q: run };

describeDb("discovery", () => {
  let first: CurrentUser;
  let second: CurrentUser;
  const cleanups: (() => Promise<unknown>)[] = [];
  const person = async (): Promise<CurrentUser> => {
    const user = await createTestUser();
    cleanups.push(user.cleanup);
    const [profile] = await db()
      .update(profiles)
      .set({ targetRoles: ["Consultant"], targetCountries: ["GB"], experienceYears: 0, workAuthorizations: [{ country: "United Kingdom", status: "needs_sponsorship" }] })
      .where(eq(profiles.userId, user.id))
      .returning();
    return { id: user.id, email: "test@example.com", profile: profile! };
  };
  beforeAll(async () => {
    [first, second] = await Promise.all([person(), person()]);
  });
  afterEach(() => {
    feeds.clear();
    asked.length = 0;
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    await Promise.all(cleanups.map((c) => c()));
    await db().delete(postings).where(like(postings.board, `test-${run}-%`));
    await db().delete(sourceChecks).where(like(sourceChecks.board, `test-${run}-%`));
    await db().delete(syncLog).where(like(syncLog.board, `test-${run}-%`));
  });

  it("stores what is relevant, closes what a board stops listing, and never on a failure", async () => {
    const b = board("life");
    feeds.set(b.board, { jobs: [job(1), job(2), job(3, { title: "Senior Consultant" }), job(4, { location: { name: "Chicago, IL" } }), job(5, { content: "<p>Requirements: at least 6 years of experience in consulting.</p>" })] });
    expect((await refresh([b])).boards[0]).toMatchObject({ ok: true, listed: 5, stored: 2, closed: 0, finished: true });
    const before = await rowsOf(b);
    expect(before.map((r) => r.externalId)).toEqual(["1", "2"]);
    expect(before[0]).toMatchObject({ countries: ["GB"], postedOn: "2026-12-20", description: "Work with clients.", sponsorship: { status: "unknown", evidence: [] }, closedAt: null });
    expect(await checkOf(b)).toMatchObject({ ok: true, openRoles: 2, problem: null });

    feeds.clear();
    expect((await refresh([b])).boards[0]).toMatchObject({ ok: false });
    expect((await rowsOf(b)).every((r) => r.closedAt === null)).toBe(true);
    expect(await checkOf(b)).toMatchObject({ ok: false, openRoles: 2, problem: expect.stringMatching(/code 500/) });

    feeds.set(b.board, { jobs: [job(1, { title: `Junior Consultant ${run}` })] });
    expect((await refresh([b])).boards[0]).toMatchObject({ closed: 1 });
    const after = await rowsOf(b);
    expect(after[0]).toMatchObject({ id: before[0]!.id, title: `Junior Consultant ${run}`, firstSeenAt: before[0]!.firstSeenAt });
    expect(after[0]!.lastSeenAt.getTime()).toBeGreaterThan(before[0]!.lastSeenAt.getTime());
    expect(after[1]!.closedAt).not.toBeNull();

    feeds.set(b.board, { jobs: [job(2), job(1, { title: "Senior Consultant" })] });
    await refresh([b]);
    // Retitled out of scope: closed and kept, so that nobody loses a mark, and open again when it fits again.
    const back = await rowsOf(b);
    expect(back.map((r) => [r.externalId, r.closedAt === null])).toEqual([["1", false], ["2", true]]);
    feeds.set(b.board, { jobs: [job(2), job(1)] });
    await refresh([b]);
    expect((await rowsOf(b)).map((r) => [r.id, r.closedAt])).toEqual(before.map((r) => [r.id, null]));
  });

  it("keeps saved and dismissed marks through a change that takes a vacancy off the list", async () => {
    const b = board("marks");
    const title = `Graduate Consultant marks${run}`;
    feeds.set(b.board, { jobs: [job(1, { title })] });
    await refresh([b]);
    const [posting] = await rowsOf(b);
    const jobId = await savePosting(first.id, posting!.id);
    await dismissPosting(second.id, posting!.id);
    feeds.set(b.board, { jobs: [job(1, { title: "Senior Consultant" })] });
    await refresh([b]);
    feeds.set(b.board, { jobs: [job(1, { title })] });
    await refresh([b]);
    const find = async (who: CurrentUser) => (await listRecommendations(who, { ...all, q: `marks${run}` })).items;
    expect((await find(first))[0]!.savedJobId).toBe(jobId);
    expect(await find(second)).toEqual([]);
  });

  it("dates a separate text by the day it was read, and reads it again after a week", async () => {
    const b = board("dated", { adapter: "smartrecruiters" });
    const item = { id: "d1", name: `Graduate Consultant ${run}`, releasedDate: "2026-12-01T00:00:00Z", location: { fullLocation: "London, United Kingdom", country: "gb" } };
    const text = (html: string) => ({ jobAd: { sections: { jobDescription: { title: "", text: html } } } });
    const dayAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    const age = (days: number) => db().update(postings).set({ requirements: sql`jsonb_set(${postings.requirements}, '{readOn}', to_jsonb(${dayAgo(days)}::text))` }).where(eq(postings.board, b.board));
    const reads = () => asked.filter((u) => u.includes("postings/d1")).length;
    const row = async () => (await rowsOf(b))[0]!;
    feeds.set("postings?", { totalFound: 1, content: [item] });

    // A text without words is not a vacancy that says nothing.
    feeds.set("postings/d1", text(""));
    await refresh([b]);
    expect(await rowsOf(b)).toEqual([]);

    feeds.set("postings/d1", text("<p>We cannot sponsor visas.</p>"));
    await refresh([b]);
    expect((await row()).sponsorship.evidence[0]!.checkedOn).toBe(dayAgo(0));
    await age(3);
    asked.length = 0;
    await refresh([b]);
    expect(reads()).toBe(0);
    expect((await row()).sponsorship.evidence[0]!.checkedOn).toBe(dayAgo(3));

    // The page is gone or empty: what was read stays, with its own date.
    await age(8);
    for (const answer of [undefined, text("")]) {
      if (answer) feeds.set("postings/d1", answer);
      else feeds.delete("postings/d1");
      await refresh([b]);
      expect((await row()).sponsorship).toMatchObject({ status: "none", evidence: [{ checkedOn: dayAgo(8) }] });
    }
    feeds.set("postings/d1", text("<p>We offer visa sponsorship for this role.</p>"));
    await refresh([b]);
    expect((await row()).sponsorship).toMatchObject({ status: "explicit", evidence: [{ checkedOn: dayAgo(0) }] });

    await db().update(postings).set({ description: "" }).where(eq(postings.board, b.board));
    asked.length = 0;
    await refresh([b]);
    expect(reads()).toBe(1);
  });

  it("closes nothing when a page comes back short", async () => {
    const b = board("short", { adapter: "smartrecruiters" });
    const item = (id: string) => ({ id, name: `Graduate Consultant ${run}`, releasedDate: "2026-12-01T00:00:00Z", location: { fullLocation: "London, United Kingdom", country: "gb" } });
    for (const id of ["s1", "s2"]) feeds.set(`postings/${id}`, { jobAd: { sections: { a: { title: "", text: "<p>Text.</p>" } } } });
    feeds.set("postings?", { totalFound: 2, content: [item("s1"), item("s2")] });
    await refresh([b]);
    feeds.set("postings?", { totalFound: 2, content: [item("s1")] });
    await refresh([b]);
    expect((await rowsOf(b)).map((r) => r.closedAt)).toEqual([null, null]);
    feeds.set("postings?", { totalFound: 1, content: [item("s1")] });
    await refresh([b]);
    expect((await rowsOf(b)).map((r) => r.closedAt === null)).toEqual([true, false]);
  });

  it("closes nothing when part of the answer could not be read", async () => {
    const b = board("odd");
    feeds.set(b.board, { jobs: [job(1), job(2)] });
    await refresh([b]);
    feeds.set(b.board, { jobs: [job(1), { id: 2 }] });
    await refresh([b]);
    expect((await rowsOf(b)).map((r) => r.closedAt)).toEqual([null, null]);
  });

  it("reads separate texts once, and goes on where it stopped", async () => {
    const b = board("slow", { adapter: "smartrecruiters" });
    const item = (id: string) => ({ id, name: `Graduate Consultant ${run}`, releasedDate: "2026-12-01T00:00:00Z", location: { fullLocation: "London, United Kingdom", country: "gb" } });
    feeds.set("postings?", { totalFound: 2, content: [item("a"), item("b")] });
    feeds.set("postings/a", { jobAd: { sections: { jobDescription: { title: "", text: "<p>Visa sponsorship is available for this role.</p>" } } } });
    // The second text fails, so it is neither stored nor taken for closed.
    expect((await refresh([b])).boards[0]).toMatchObject({ ok: true, stored: 1 });
    expect((await rowsOf(b))[0]!.sponsorship.status).toBe("explicit");
    asked.length = 0;
    feeds.set("postings/b", { jobAd: { sections: { jobDescription: { title: "", text: "<p>Text.</p>" } } } });
    expect((await refresh([b])).boards[0]).toMatchObject({ stored: 2 });
    expect(asked.filter((u) => u.includes("postings/a"))).toHaveLength(0);

    const late = board("late", { adapter: "smartrecruiters" });
    const report = await refresh([late], 4000);
    expect(report).toMatchObject({ boards: [], waiting: 1 });
    expect(await checkOf(late)).toBeUndefined();
  });

  it("adds the official register for a silent UK vacancy, and keeps it when the register is out of reach", async () => {
    const b = board("register", { ukRegisterName: `Testco ${run} Limited` });
    const csv = "https://assets.publishing.service.gov.uk/media/x/SP_-_Worker_and_Temporary_Worker_Web_Register_-_2026-12-24.csv";
    feeds.set(b.board, { jobs: [job(1), job(2, { content: "<p>We cannot sponsor visas.</p>" }), job(3, { location: { name: "Dublin" } })] });
    feeds.set("register-of-licensed-sponsors-workers", `<a href="${csv}">`);
    feeds.set("assets.publishing", ["Organisation Name,Town/City,County,Type & Rating,Route", `Testco ${run} Limited,London,,Worker (A rating),Skilled Worker`, ...Array<string>(1000).fill("Other Ltd,Leeds,,Worker (A rating),Skilled Worker")].join("\n"));
    expect((await refresh([b])).registerDate).toBe("2026-12-24");
    const status = async () => (await rowsOf(b)).map((r) => r.sponsorship.status);
    expect(await status()).toEqual(["possible", "none", "unknown"]);
    feeds.delete("register-of-licensed-sponsors-workers");
    await refresh([b]);
    expect(await status()).toEqual(["possible", "none", "unknown"]);
  });

  it("recommends, saves and dismisses for one person only", async () => {
    const [b, twin] = [board("rec"), board("twin")];
    const title = (t: string) => `Graduate Consultant ${t} rec${run}`;
    feeds.set(b.board, {
      jobs: [
        job(1, { title: title("Retail"), content: "<p>Visa sponsorship is available for this role.</p>" }),
        job(2, { title: title("Energy"), content: "<p>We cannot sponsor visas for this role.</p>" }),
        job(3, { title: title("Health") }),
        job(4, { title: title("Banking"), first_published: "2025-01-01T00:00:00Z", location: { name: "Dublin" } }),
      ],
    });
    feeds.set(twin.board, { jobs: [job(9, { title: title("Health") })] });
    await refresh([b, twin]);
    await consolidate([...(await rowsOf(b)), ...(await rowsOf(twin))].map((r) => r.id));
    const filters = { ...all, q: `rec${run}` };
    const page = await listRecommendations(first, filters);
    expect(page.total).toBe(4);
    expect(page.counts).toEqual({ open_to_you: 0, sponsored: 1, unverified: 2, excluded: 1 });
    expect(page.items.map((r) => r.group)).toEqual(["sponsored", "unverified", "unverified", "excluded"]);
    expect(page.items[0]).toMatchObject({ savedJobId: null, relevance: 100, posting: { company: `Testco ${run}` } });
    expect(page.items[0]!.posting).not.toHaveProperty("description");
    expect(page.items[3]!.reasons[0]).toContain("We cannot sponsor visas for this role.");
    expect(page.sources.length).toBeGreaterThanOrEqual(40);
    expect((await listRecommendations(first, { ...filters, group: "excluded" })).total).toBe(1);
    expect((await listRecommendations(first, { ...filters, countries: ["IE"] })).total).toBe(1);
    expect((await listRecommendations(first, { ...filters, days: 60 })).total).toBe(3);
    expect((await listRecommendations(first, { ...filters, group: "unverified", page: 2 })).items).toEqual([]);
    expect((await listRecommendations(first, { ...filters, q: `rec${run}%` })).total).toBe(0);

    const c = page.items.find((r) => r.posting.title === title("Health"))!.posting.id;
    const cs = await db().select({ id: postings.id }).from(postings).where(eq(postings.title, title("Health")));
    const other = cs.find((r) => r.id !== c)!.id;
    const jobId = await savePosting(first.id, c);
    expect(await savePosting(first.id, c)).toBe(jobId);
    expect(await savePosting(first.id, other)).toBe(jobId);
    const [saved] = await db().select().from(jobs).where(eq(jobs.id, jobId));
    expect(saved).toMatchObject({ userId: first.id, source: "url", postingId: c, status: "saved", company: `Testco ${run}`, postedOn: "2026-12-20", sponsorship: { status: "unknown" } });
    expect(saved!.requirements).not.toBeNull();
    expect(await db().select().from(jobFits).where(eq(jobFits.jobId, jobId))).toHaveLength(1);
    const savedBy = async (who: CurrentUser) => (await listRecommendations(who, filters)).items.find((r) => r.posting.title === title("Health"))?.savedJobId;
    expect(await savedBy(first)).toBe(jobId);
    expect(await savedBy(second)).toBeNull();
    const theirs = await savePosting(second.id, c);
    expect(theirs).not.toBe(jobId);

    // Both copies of the vacancy disappear, and only for the person who dismissed one.
    await dismissPosting(first.id, other);
    await dismissPosting(first.id, other);
    expect((await listRecommendations(first, filters)).total).toBe(3);
    expect((await listRecommendations(second, filters)).total).toBe(4);
    expect(await db().select().from(dismissedPostings).where(and(eq(dismissedPostings.userId, second.id), inArray(dismissedPostings.postingId, [c, other])))).toEqual([]);
    await expect(savePosting(first.id, crypto.randomUUID())).rejects.toThrow(UserError);
    await expect(dismissPosting(first.id, crypto.randomUUID())).rejects.toThrow(UserError);
  });

  it("uses a job the person had added from the same link, without changing their words", async () => {
    const b = board("own");
    feeds.set(b.board, { jobs: [job(70, { title: `Junior Consultant own${run}` })] });
    await refresh([b]);
    const [posting] = await rowsOf(b);
    const { createJob } = await import("@/server/jobs/core");
    const mine = await createJob(first, { source: "url", title: "My own title", company: null, location: null, employmentType: null, salary: null, postedOn: null, deadline: null, url: posting!.url, description: "", allowSimilar: false });
    expect(await savePosting(first.id, posting!.id)).toBe(mine.id);
    const [saved] = await db().select().from(jobs).where(eq(jobs.id, mine.id));
    expect(saved).toMatchObject({ title: "My own title", description: "Work with clients.", postingId: posting!.id });
  });

  it("counts a degree only when it is confirmed", async () => {
    const who = await person();
    const b = board("degree");
    feeds.set(b.board, { jobs: [job(1, { title: `Graduate Consultant deg${run}` })] });
    await refresh([b]);
    const status = async () => (await listRecommendations(who, { ...all, q: `deg${run}` })).items[0]!.sponsorship.status;
    const [fact] = await db().insert(careerFacts).values({ userId: who.id, kind: "education", status: "suggested", title: "BSc Economics", organization: "University of Leeds" }).returning();
    expect(await status()).toBe("unknown");
    await db().update(careerFacts).set({ status: "confirmed" }).where(eq(careerFacts.id, fact!.id));
    expect(await status()).toBe("graduate_route");
  });

  it("lets one person's request through in ten minutes, for everyone", async () => {
    const list = [board("ask1"), board("ask2")];
    for (const b of list) feeds.set(b.board, { jobs: [job(1)] });
    await refresh(list);
    const lock = `test-${run}-lock`;
    await expect(requestRefresh(first, { boards: list, reader, lock })).rejects.toThrow(/again in \d+ minutes?/);
    await db().update(sourceChecks).set({ checkedAt: new Date(Date.now() - 11 * 60_000) }).where(inArray(sourceChecks.board, list.map((b) => b.board)));
    const both = await Promise.allSettled([requestRefresh(first, { boards: list, reader, lock }), requestRefresh(second, { boards: list, reader, lock })]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(both.find((r) => r.status === "fulfilled")).toMatchObject({ value: { checked: 2, failed: 0 } });
  });

  it("does not call a board read when a request could not read it", async () => {
    const b = board("unread");
    const lock = `test-${run}-lock2`;
    feeds.set(b.board, { jobs: [job(1)] });
    await refresh([b]);
    const old = new Date(Date.now() - 60 * 60_000);
    await db().update(sourceChecks).set({ checkedAt: old }).where(eq(sourceChecks.board, b.board));
    // No time to read anything.
    expect(await requestRefresh(first, { boards: [b], reader, lock, until: Date.now() })).toEqual({ checked: 0, failed: 0 });
    expect((await checkOf(b))!.checkedAt).toEqual(old);
    await expect(requestRefresh(first, { boards: [b], reader, lock })).rejects.toThrow(UserError);
  });

  it("guards the scheduled address", async () => {
    const call = (authorization?: string) => GET(new Request("https://app.test/api/cron/refresh", { headers: authorization ? { authorization } : {} }));
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "a-test-secret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("a-test-secret")).status).toBe(401);
  });
});
