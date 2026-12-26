import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { applications, careerFacts, db, jobFits, jobs, profiles } from "@/db";
import { readFilters } from "@/lib/jobs/list";
import { newJobSchema, type NewJobInput } from "@/lib/jobs/schema";
import { assessWithAI, assessWithRules, createJob, deleteJob, dismissJob, findJobByUrl, restoreJob, startApplication, updateJob, type Person } from "@/server/jobs/core";
import { getJobDetail, getOwnedJob, listJobs } from "@/server/jobs/queries";
import { createTestUser, describeDb } from "./helpers";

const TODAY = "2026-12-26";
const input = (over: Partial<NewJobInput> = {}) =>
  newJobSchema.parse({ source: "text", title: "", company: "", location: "", employmentType: "", salary: "", postedOn: "", deadline: "", url: "", description: "", ...over });

describeDb("jobs", () => {
  const cleanups: (() => Promise<unknown>)[] = [];
  let owner: Person;
  let stranger: Person;
  async function person(): Promise<Person> {
    const user = await createTestUser();
    cleanups.push(user.cleanup);
    const [profile] = await db().select().from(profiles).where(eq(profiles.userId, user.id));
    return { id: user.id, profile: profile! };
  }
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([person(), person()]);
  });
  afterAll(() => Promise.all(cleanups.map((c) => c())));

  const list = (who: Person, params = {}) => listJobs(who.id, readFilters(params), TODAY);

  it("saves what was stated, null for the rest, and a first fit check", async () => {
    const { id, status } = await createJob(owner, input({ title: "Analyst", description: "Singaporeans only. Excel needed." }));
    expect(status).toBe("created");
    const detail = await getJobDetail(owner.id, id);
    expect(detail?.job).toMatchObject({ title: "Analyst", company: null, location: null, salary: null, deadline: null, postedOn: null, status: "saved" });
    expect(detail?.job.requirements?.workAuthorization?.quote).toBe("Singaporeans only.");
    expect(detail?.fit).toMatchObject({ engine: "rules", score: null, coverage: 0 });
    expect(detail?.outOfDate).toBe(false);
  });

  it("points to the saved job instead of saving it twice", async () => {
    const first = await createJob(owner, input({ source: "url", url: "https://jobs.example.com/77?utm_source=a", title: "Associate", company: "Acme", location: "Jakarta" }));
    expect(await createJob(owner, input({ url: "http://JOBS.example.com/77/#x", title: "Other" }))).toEqual({ status: "duplicate", id: first.id });
    expect(await findJobByUrl(owner.id, "https://jobs.example.com/77")).toBe(first.id);
    expect(await findJobByUrl(stranger.id, "https://jobs.example.com/77")).toBeNull();
    const twin = input({ title: "associate", company: "ACME", location: "Jakarta", url: "https://board.example.org/a" });
    expect(await createJob(owner, twin)).toEqual({ status: "similar", id: first.id });
    expect((await createJob(owner, { ...twin, allowSimilar: true })).status).toBe("created");
    expect((await createJob(stranger, twin)).status).toBe("created");
  });

  it("saves once when sent several times at the same moment", async () => {
    const job = input({ title: "Trainee", company: "Race" });
    const results = await Promise.all([1, 2, 3].map(() => createJob(owner, job)));
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(results.filter((r) => r.status === "created")).toHaveLength(1);
  });

  it("edits the details, keeps the posting's text, and refuses to become a duplicate", async () => {
    const a = await createJob(owner, input({ title: "Edit me", company: "One", description: "Original text" }));
    const b = await createJob(owner, input({ title: "Edit me", company: "Two" }));
    const { source: _source, allowSimilar: _allow, ...details } = input({ title: "Edited", company: "One", description: "Changed", deadline: "2026-12-01" });
    await updateJob(owner, { id: a.id, ...details });
    expect(await getOwnedJob(owner.id, a.id)).toMatchObject({ title: "Edited", description: "Original text", deadline: "2026-12-01" });
    expect((await getJobDetail(owner.id, a.id))?.fit?.gates.find((g) => g.key === "deadline")?.verdict).toBe("fail");
    await expect(updateJob(owner, { id: b.id, ...details })).rejects.toThrow("already have another job");
  });

  it("dismisses, restores and filters", async () => {
    const who = await person();
    const { id } = await createJob(who, input({ title: "100% remote_role", company: "Filter Co", location: "Singapore" }));
    await createJob(who, input({ title: "Late", company: "B", deadline: "2027-02-01" }));
    await createJob(who, input({ title: "Early", company: "C", deadline: "2027-01-02" }));
    expect((await list(who)).map((r) => r.title)).toEqual(["Early", "Late", "100% remote_role"]);
    expect((await list(who, { q: "0% remote_" })).map((r) => r.id)).toEqual([id]);
    expect(await list(who, { q: "e%e" })).toEqual([]);
    await dismissJob(who.id, id);
    expect((await list(who, { status: "dismissed" })).map((r) => r.id)).toEqual([id]);
    await restoreJob(who.id, id);
    expect((await getOwnedJob(who.id, id))?.status).toBe("saved");
    await startApplication(who.id, { id });
    await dismissJob(who.id, id);
    await restoreJob(who.id, id);
    expect((await getOwnedJob(who.id, id))?.status).toBe("applied");
  });

  it("starts one application, asking for what the posting did not state", async () => {
    const { id } = await createJob(owner, input({ title: "Apply here", description: "No company", deadline: "2027-01-31" }));
    await expect(startApplication(owner.id, { id })).rejects.toThrow("company");
    const applicationId = await startApplication(owner.id, { id, company: "Named by me", title: "Ignored" });
    expect(await startApplication(owner.id, { id })).toBe(applicationId);
    const [row] = await db().select().from(applications).where(eq(applications.id, applicationId));
    expect(row).toMatchObject({ jobId: id, company: "Named by me", roleTitle: "Apply here", deadline: "2027-01-31" });
    expect(await getJobDetail(owner.id, id)).toMatchObject({ job: { status: "applied", company: null }, application: { id: applicationId } });
  });

  it("uses confirmed facts only, keeps one result, and says when it is out of date", async () => {
    const who = await person();
    const { id } = await createJob(who, input({ title: "Consulting Analyst", description: "Requirements:\n- Excel\n- Teamwork" }));
    const [fact] = await db().insert(careerFacts).values({ userId: who.id, kind: "experience", status: "suggested", title: "Intern", detail: "Built Excel models in a team" }).returning();
    expect((await getJobDetail(who.id, id))?.outOfDate).toBe(false);
    await assessWithRules(who, id);
    expect((await getJobDetail(who.id, id))?.fit?.score).toBeNull();

    await db().update(careerFacts).set({ status: "confirmed", updatedAt: new Date(Date.now() + 60_000) }).where(eq(careerFacts.id, fact!.id));
    expect((await getJobDetail(who.id, id))?.outOfDate).toBe(true);
    await db().update(careerFacts).set({ updatedAt: new Date(Date.now() - 60_000) }).where(eq(careerFacts.id, fact!.id));
    await assessWithRules(who, id);
    const checked = await getJobDetail(who.id, id);
    expect(checked?.outOfDate).toBe(false);
    expect(checked?.fit?.dimensions.find((d) => d.key === "analytical")).toMatchObject({ score: 100, evidence: [{ factId: fact!.id }] });
    expect(await db().select().from(jobFits).where(eq(jobFits.jobId, id))).toHaveLength(1);

    await db().delete(careerFacts).where(eq(careerFacts.id, fact!.id));
    expect((await getJobDetail(who.id, id))?.outOfDate).toBe(true);
    expect((await list(who))[0]?.fit?.outOfDate).toBe(true);
  });

  it("shows nothing to another user and lets them change nothing", async () => {
    const { id } = await createJob(owner, input({ title: "Private", company: "Secret Co", description: "Excel" }));
    expect(await getOwnedJob(stranger.id, id)).toBeNull();
    expect(await getJobDetail(stranger.id, id)).toBeNull();
    expect((await list(stranger, { q: "Private" })).length).toBe(0);
    const { source: _source, allowSimilar: _allow, ...details } = input({ title: "Hacked" });
    const attempts = [
      () => updateJob(stranger, { id, ...details }),
      () => dismissJob(stranger.id, id),
      () => restoreJob(stranger.id, id),
      () => deleteJob(stranger.id, id),
      () => assessWithRules(stranger, id),
      () => assessWithAI(stranger, id),
      () => startApplication(stranger.id, { id }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow("no longer exists");
    expect(await getOwnedJob(owner.id, id)).toMatchObject({ title: "Private", status: "saved" });
    expect(await db().select().from(jobFits).where(eq(jobFits.userId, stranger.id)).then((r) => r.filter((f) => f.jobId === id))).toEqual([]);
  });

  it("treats a malformed id as a missing job", async () => {
    expect(await getJobDetail(owner.id, "not-an-id")).toBeNull();
  });

  it("deletes the job and its check but keeps the application", async () => {
    const { id } = await createJob(owner, input({ title: "Delete me", company: "Gone" }));
    const applicationId = await startApplication(owner.id, { id });
    await deleteJob(owner.id, id);
    expect(await db().select().from(jobs).where(eq(jobs.id, id))).toEqual([]);
    expect(await db().select().from(jobFits).where(eq(jobFits.jobId, id))).toEqual([]);
    const [row] = await db().select().from(applications).where(eq(applications.id, applicationId));
    expect(row).toMatchObject({ company: "Gone", jobId: null });
    await expect(deleteJob(owner.id, id)).rejects.toThrow("no longer exists");
  });
});
