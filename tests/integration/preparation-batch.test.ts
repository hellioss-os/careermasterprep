import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { applicationEvents, applications, careerFacts, cvVersions, db, jobs, preparationBatches, preparationEvents, preparations, profiles } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { REASON_GAP } from "@/lib/preparation/letter";
import { changeStage, getOwnedApplication } from "@/server/applications/core";
import { getDashboard } from "@/server/applications/queries";
import { correctStage, deleteApplication, moveStage } from "@/server/applications/service";
import * as core from "@/server/preparation/core";
import { savePosting } from "@/server/preparation/posting";
import { getBatch, listBatches, listEvents, loadPreparations } from "@/server/preparation/queries";
import { selectionSchema, sentSchema } from "@/server/preparation/schemas";
import { prepareNext } from "@/server/preparation/work";
import * as tailor from "@/server/cv/tailor";
import { createTestUser, describeDb } from "./helpers";

vi.mock("@/server/preparation/posting", () => ({ savePosting: vi.fn() }));

type Person = CurrentUser & { timeZone: string };

describeDb("preparing many applications", () => {
  let owner: Person;
  let stranger: Person;
  const cleanups: (() => PromiseLike<unknown>)[] = [];
  const person = async (): Promise<Person> => {
    const made = await createTestUser();
    cleanups.push(made.cleanup);
    const [profile] = await db().select().from(profiles).where(eq(profiles.userId, made.id));
    await db().insert(careerFacts).values({ userId: made.id, kind: "experience", title: "Research intern", organization: "Lintas Advisory", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Interviewed 14 shop owners." });
    return { id: made.id, email: "test@example.com", profile: profile!, timeZone: made.timeZone };
  };
  beforeAll(async () => {
    stranger = await person();
  });
  beforeEach(async () => {
    owner = await person();
    vi.restoreAllMocks();
  });
  afterAll(() => Promise.all(cleanups.map((c) => c())));

  let n = 0;
  const job = async (over: Partial<typeof jobs.$inferInsert> = {}, userId = owner.id) =>
    (await db().insert(jobs).values({ userId, source: "manual", dedupeKey: `k${n++}`, title: `Analyst ${n}`, company: `Firm ${n}`, url: "https://example.com/apply", ...over }).returning())[0]!.id;
  const choose = (jobIds: string[], over: object = {}) => selectionSchema.parse({ postingIds: [], jobIds, template: "one_page", withCoverLetter: false, ...over });
  const start = async (jobIds: string[], over: object = {}) => core.createBatch(owner, choose(jobIds, over));
  const runAll = async (batchId: string) => {
    for (let i = 0; i < 25; i++) if ((await prepareNext(owner, batchId)).state !== "worked") return;
  };
  const rowsOf = async (batchId: string) => (await getBatch(owner.id, batchId))!.rows;
  const cvs = () => db().select().from(cvVersions).where(eq(cvVersions.userId, owner.id));
  const apps = () => db().select().from(applications).where(eq(applications.userId, owner.id));

  it("makes five separate preparations, CVs and applications out of five jobs, and submits none", async () => {
    const ids = await Promise.all([1, 2, 3, 4, 5].map(() => job()));
    const batchId = await start(ids);
    await runAll(batchId);
    const rows = await rowsOf(batchId);
    expect(rows.map((r) => r.status)).toEqual(Array(5).fill("needs_review"));
    expect(new Set(rows.map((r) => r.cv!.id)).size).toBe(5);
    expect(new Set(rows.map((r) => r.application!.id)).size).toBe(5);
    expect(await cvs()).toHaveLength(5);
    expect((await apps()).map((a) => [a.stage, a.submittedOn])).toEqual(Array(5).fill(["preparing", null]));
    expect((await prepareNext(owner, batchId)).state).toBe("done");
    expect((await listEvents(owner.id, rows[0]!.id)).map((e) => [e.actor, e.fromStatus, e.toStatus])).toEqual([
      ["person", null, "queued"],
      ["app", "queued", "preparing"],
      ["app", "preparing", "needs_review"],
    ]);
  });

  it("takes postings through savePosting, and counts one job chosen twice once", async () => {
    const id = await job();
    vi.mocked(savePosting).mockResolvedValue(id);
    const posting = crypto.randomUUID();
    const batchId = await core.createBatch(owner, choose([id, id], { postingIds: [posting, posting.toUpperCase()] }));
    expect(savePosting).toHaveBeenCalledTimes(1);
    expect(savePosting).toHaveBeenCalledWith(owner.id, posting);
    expect(await rowsOf(batchId)).toHaveLength(1);
  });

  it("limits a batch to between 1 and 20 jobs", () => {
    const input = (count: number) => ({ postingIds: [], jobIds: Array.from({ length: count }, () => crypto.randomUUID()), template: "standard", withCoverLetter: false });
    expect(selectionSchema.safeParse(input(0)).success).toBe(false);
    expect(selectionSchema.safeParse(input(20)).success).toBe(true);
    expect(selectionSchema.safeParse(input(21)).success).toBe(false);
  });

  it("gives two tabs different rows, and never works on one twice", async () => {
    const batchId = await start(await Promise.all([job(), job(), job()]));
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => prepareNext(owner, batchId)));
    expect(results.filter((r) => r.state === "worked")).toHaveLength(3);
    expect(await cvs()).toHaveLength(3);
    expect(await apps()).toHaveLength(3);
  });

  it("names a job that is already in work instead of preparing it again", async () => {
    const [a, b] = [await job({ title: "Analyst", company: "Aksara" }), await job()];
    const first = await start([a]);
    await expect(start([a])).rejects.toThrow("Analyst at Aksara");
    const second = await start([a, b]);
    expect((await rowsOf(second)).map((r) => [r.status, r.note.split(":")[0]])).toEqual([
      ["cancelled", "Left out"],
      ["queued", ""],
    ]);
    expect(await rowsOf(first)).toMatchObject([{ status: "queued" }]);
    // The same choice sent twice at the same moment.
    const c = await job();
    const both = await Promise.allSettled([start([c]), start([c])]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db().select().from(preparations).where(eq(preparations.jobId, c))).toHaveLength(1);
  });

  it("leaves out a job already applied for", async () => {
    const id = await job();
    await db().insert(applications).values({ userId: owner.id, jobId: id, company: "A", roleTitle: "B", stage: "interview" });
    await expect(start([id])).rejects.toThrow("Already in work or applied for");
  });

  it("stops what has not started, keeps what is done, and resumes on request", async () => {
    const batchId = await start(await Promise.all([job(), job(), job()]));
    await prepareNext(owner, batchId);
    expect(await core.stopBatch(owner.id, batchId)).toBe(2);
    expect((await rowsOf(batchId)).map((r) => r.status)).toEqual(["needs_review", "cancelled", "cancelled"]);
    expect((await prepareNext(owner, batchId)).state).toBe("done");
    await core.retry(owner.id, (await rowsOf(batchId))[1]!.id);
    await runAll(batchId);
    expect((await rowsOf(batchId)).map((r) => r.status)).toEqual(["needs_review", "needs_review", "cancelled"]);
    expect(await cvs()).toHaveLength(2);
  });

  it("carries on from an interrupted attempt without a second CV or application", async () => {
    const batchId = await start([await job()]);
    const real = tailor.createTailoredCv;
    // The CV is saved, and then the request dies before anything is written down.
    let release = () => {};
    const made = new Promise<void>((resolve) => {
      vi.spyOn(tailor, "createTailoredCv").mockImplementation(async (...args) => {
        await real(...args);
        resolve();
        return new Promise((_, reject) => (release = () => reject(new Error("gone"))));
      });
    });
    const dead = prepareNext(owner, batchId);
    await made;
    expect((await prepareNext(owner, batchId)).state).toBe("busy");
    await db().update(preparations).set({ startedAt: sql`now() - interval '4 minutes'` }).where(eq(preparations.batchId, batchId));
    vi.restoreAllMocks();
    expect(await prepareNext(owner, batchId)).toMatchObject({ state: "worked", status: "needs_review" });
    // The first request wakes up late and must not undo the result.
    release();
    expect((await dead).state).toBe("busy");
    expect(await rowsOf(batchId)).toMatchObject([{ status: "needs_review" }]);
    expect(await cvs()).toHaveLength(1);
    expect(await apps()).toHaveLength(1);
  });

  it("gives up on a job that keeps being interrupted", async () => {
    const batchId = await start([await job()]);
    const id = (await rowsOf(batchId))[0]!.id;
    for (let i = 0; i < 3; i++) {
      expect(await core.claimNext(owner.id, batchId, 3)).toMatchObject({ id });
      await db().update(preparations).set({ startedAt: sql`now() - interval '4 minutes'` }).where(eq(preparations.id, id));
    }
    expect(await prepareNext(owner, batchId)).toMatchObject({ status: "failed" });
    await core.retry(owner.id, id);
    expect(await prepareNext(owner, batchId)).toMatchObject({ status: "needs_review" });
  });

  it("says why one failed, goes on with the rest, and can be tried again", async () => {
    const batchId = await start([await job({ company: null }), await job()]);
    await runAll(batchId);
    let rows = await rowsOf(batchId);
    expect(rows.map((r) => r.status)).toEqual(["failed", "needs_review"]);
    expect(rows[0]!.note).toContain("Add the company");
    await db().update(jobs).set({ company: "Now known" }).where(eq(jobs.id, rows[0]!.job.id));
    await core.retry(owner.id, rows[0]!.id);
    await expect(core.retry(owner.id, rows[0]!.id)).rejects.toThrow("changed");
    await runAll(batchId);
    rows = await rowsOf(batchId);
    expect(rows.map((r) => r.status)).toEqual(["needs_review", "needs_review"]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(tailor, "createTailoredCv").mockRejectedValue(new Error("secret detail"));
    const other = await start([await job()]);
    await runAll(other);
    const [broken] = await rowsOf(other);
    expect(broken).toMatchObject({ status: "failed" });
    expect(broken!.note).not.toContain("secret");
  });

  it("makes nothing for a job that rules the person out, until they choose to go on", async () => {
    const batchId = await start([await job({ deadline: "2020-01-01" })]);
    await runAll(batchId);
    const [row] = await rowsOf(batchId);
    expect(row).toMatchObject({ status: "needs_review", cv: null, application: null });
    expect(row!.failedGates.map((g) => g.key)).toEqual(["deadline"]);
    await expect(core.approve(owner, row!.id)).rejects.toThrow("Prepare anyway");
    await core.prepareAnyway(owner.id, row!.id);
    await runAll(batchId);
    expect(await cvs()).toHaveLength(1);
    await core.approve(owner, row!.id);
    expect(await rowsOf(batchId)).toMatchObject([{ status: "awaiting_user_submission", anyway: true }]);
  });

  it("writes a letter from confirmed facts with a gap, and does not approve until the person fills it", async () => {
    const batchId = await start([await job({ title: "Junior Analyst", company: "Northgate" })], { withCoverLetter: true });
    await runAll(batchId);
    const [row] = await rowsOf(batchId);
    expect(row!.coverLetterEngine).toBe("rules");
    expect(row!.coverLetter).toContain("Junior Analyst role at Northgate");
    expect(row!.coverLetter).toContain("Interviewed 14 shop owners.");
    await expect(core.approve(owner, row!.id)).rejects.toThrow("your own reason");
    const before = row!.coverLetter!;
    const text = before.replace(REASON_GAP, "Your retail work is what I want to learn.");
    await core.saveLetter(owner.id, { id: row!.id, text, before });
    await expect(core.saveLetter(owner.id, { id: row!.id, text: "Old page", before })).rejects.toThrow("changed somewhere else");
    await core.approve(owner, row!.id);
    await expect(core.saveLetter(owner.id, { id: row!.id, text: "Late", before: text })).rejects.toThrow("not open for changes");
  });

  const prepared = async () => {
    const batchId = await start([await job()]);
    await runAll(batchId);
    const [row] = await rowsOf(batchId);
    return { batchId, id: row!.id, applicationId: row!.application!.id, cvId: row!.cv!.id };
  };
  const statusOf = async (id: string) => (await loadPreparations(owner.id, { id }))[0]!.status;

  it("approves into Prepared and not Submitted, once, with the CV linked", async () => {
    const { id, applicationId, cvId } = await prepared();
    const results = await Promise.allSettled([core.approve(owner, id), core.approve(owner, id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await getOwnedApplication(owner.id, applicationId)).toMatchObject({ stage: "prepared", submittedOn: null, cvVersionId: cvId });
    expect((await listEvents(owner.id, id)).slice(-2).map((e) => [e.actor, e.toStatus])).toEqual([
      ["person", "approved"],
      ["app", "awaiting_user_submission"],
    ]);
    const history = await db().select().from(applicationEvents).where(eq(applicationEvents.applicationId, applicationId));
    expect(history.map((e) => e.type).sort()).toEqual(["created", "cv_linked", "stage_changed"]);
    const { sendFrom, batches } = await getDashboard(owner.id);
    expect(sendFrom[applicationId]).toContain(`#p-${id}`);
    expect(batches).toEqual([]);
  });

  it("approves only the rows without a problem from a list", async () => {
    const batchId = await start([await job(), await job(), await job({ deadline: "2020-01-01", title: "Closed", company: "Shut" })]);
    await runAll(batchId);
    const rows = await rowsOf(batchId);
    const result = await core.approveAll(owner, batchId, rows.map((r) => r.id));
    expect(result).toEqual({ approved: 2, left: ["Closed at Shut"] });
    await expect(core.approveAll(owner, batchId, [crypto.randomUUID()])).rejects.toThrow("no longer exists");
  });

  it("reaches submitted only when the person says so, and keeps both records together", async () => {
    const { id, applicationId } = await prepared();
    await expect(core.markSent(owner, { id, submittedByMe: true, submittedOn: null })).rejects.toThrow("changed");
    await core.approve(owner, id);
    expect(sentSchema.safeParse({ id, submittedByMe: false, submittedOn: "" }).success).toBe(false);
    await expect(core.markSent(owner, { id, submittedByMe: true, submittedOn: "2099-01-01" })).rejects.toThrow("future");
    await core.markSent(owner, { id, submittedByMe: true, submittedOn: "2026-12-01" });
    expect(await statusOf(id)).toBe("submitted");
    expect(await getOwnedApplication(owner.id, applicationId)).toMatchObject({ stage: "submitted", submittedOn: "2026-12-01" });
    expect((await listEvents(owner.id, id)).filter((e) => e.toStatus === "submitted")).toMatchObject([{ actor: "person" }]);
    await expect(core.remove(owner.id, id)).rejects.toThrow("changed");
    await expect(core.move(owner.id, { id, from: ["awaiting_user_submission"], to: "submitted", actor: "app", event: "" })).rejects.toThrow("No such move");
  });

  it("follows what the person does in the tracker", async () => {
    const { id, applicationId } = await prepared();
    await core.approve(owner, id);
    await moveStage(owner, { id: applicationId, from: "prepared", to: "submitted", submittedByMe: true });
    expect(await statusOf(id)).toBe("submitted");
    await correctStage(owner, { id: applicationId, from: "submitted", to: "prepared", note: "Not sent after all" });
    expect(await statusOf(id)).toBe("awaiting_user_submission");
    await core.reopen(owner, id);
    expect(await statusOf(id)).toBe("needs_review");
    expect(await getOwnedApplication(owner.id, applicationId)).toMatchObject({ stage: "preparing" });
    await changeStage(owner, { applicationId, from: "preparing", to: "interview" });
    expect(await statusOf(id)).toBe("needs_review");
    await expect(core.approve(owner, id)).rejects.toThrow("already at Interview");
    await deleteApplication(owner, applicationId);
    expect(await statusOf(id)).toBe("cancelled");
  });

  it("stops at the daily limit and keeps the rest waiting", async () => {
    const batchId = await start([await job()]);
    const [row] = await rowsOf(batchId);
    await db().insert(preparationEvents).values(Array.from({ length: 60 }, () => ({ userId: owner.id, preparationId: row!.id, actor: "app" as const, toStatus: "preparing" as const })));
    expect(await prepareNext(owner, batchId)).toMatchObject({ state: "limited" });
    expect(await rowsOf(batchId)).toMatchObject([{ status: "queued" }]);
  });

  it("shows another user nothing and lets them change nothing", async () => {
    const { batchId, id, applicationId } = await prepared();
    expect(await getBatch(stranger.id, batchId)).toBeNull();
    expect(await loadPreparations(stranger.id, { id })).toEqual([]);
    expect(await listEvents(stranger.id, id)).toEqual([]);
    expect(await listBatches(stranger.id)).toEqual([]);
    const theirJob = await job({}, owner.id);
    const attempts = [
      core.createBatch(stranger, choose([theirJob])),
      prepareNext(stranger, batchId),
      core.stopBatch(stranger.id, batchId),
      core.approve(stranger, id),
      core.approveAll(stranger, batchId, [id]),
      core.reopen(stranger, id),
      core.remove(stranger.id, id),
      core.retry(stranger.id, id),
      core.prepareAnyway(stranger.id, id),
      core.saveLetter(stranger.id, { id, text: "x", before: "" }),
      core.markSent(stranger, { id, submittedByMe: true, submittedOn: null }),
      changeStage(stranger, { applicationId, from: "preparing", to: "submitted" }),
    ];
    expect((await Promise.allSettled(attempts)).map((r) => r.status)).toEqual(attempts.map(() => "rejected"));
    expect(await statusOf(id)).toBe("needs_review");
    expect(await getOwnedApplication(owner.id, applicationId)).toMatchObject({ stage: "preparing" });
    expect(await db().select().from(preparationBatches).where(eq(preparationBatches.userId, stranger.id))).toEqual([]);
  });
});

