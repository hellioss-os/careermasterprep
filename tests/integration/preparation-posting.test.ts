import { eq, like } from "drizzle-orm";
import { afterAll, expect, it, vi } from "vitest";
import { db, jobs, postings, preparations } from "@/db";
import * as tailor from "@/server/cv/tailor";
import * as core from "@/server/preparation/core";
import { prepareNext } from "@/server/preparation/work";
import { postingOf } from "@/server/preparation/queries";
import { describeDb } from "./helpers";
import { apps, choose, cvs, freshPeople, job, owner, rowsOf, runAll, start, statusOf } from "./preparation-kit";

const run = `prep-${crypto.randomUUID()}`;
let n = 0;
const posting = async (over: Partial<typeof postings.$inferInsert> = {}) =>
  (
    await db()
      .insert(postings)
      .values({ adapter: "greenhouse", board: run, externalId: `${n++}`, title: "Trainee", company: "Testco", url: `https://example.com/${run}/${n}`, description: "Work with clients.", sponsorship: { status: "unknown", evidence: [] }, dedupeKey: `${run}-${n}`, ...over })
      .returning()
  )[0]!.id;
const close = (id: string, closedAt: Date | null = new Date()) => db().update(postings).set({ closedAt }).where(eq(postings.id, id));

describeDb("jobs that come from a public posting", () => {
  freshPeople();
  afterAll(() => db().delete(postings).where(like(postings.board, run)));

  it("makes one job out of one role chosen on two boards", async () => {
    const same = { dedupeKey: `${run}-same` };
    const [a, b] = [await posting(same), await posting({ ...same, adapter: "lever" })];
    const batchId = await core.createBatch(owner, choose([], { postingIds: [a, b] }));
    expect(await db().select().from(jobs).where(eq(jobs.userId, owner.id))).toHaveLength(1);
    expect(await rowsOf(batchId)).toHaveLength(1);
  });

  it("makes nothing for a vacancy taken down before its turn, until the person chooses to go on", async () => {
    const id = await posting();
    const batchId = await start([await job({ postingId: id })]);
    const at = new Date();
    await close(id, at);
    await runAll(batchId);
    const [row] = await rowsOf(batchId);
    expect(row).toMatchObject({ status: "needs_review", cv: null, application: null, ruledOut: true });
    expect(row!.posting?.closedAt).toEqual(at);
    expect(row!.note).toContain("took it down");
    await expect(core.approve(owner, row!.id)).rejects.toThrow("took this vacancy down");
    await core.prepareAnyway(owner.id, row!.id);
    await runAll(batchId);
    expect(await cvs()).toHaveLength(1);
    await core.approve(owner, row!.id);
    expect(await statusOf(row!.id)).toBe("awaiting_user_submission");
  });

  it("asks again when it is taken down after it was prepared, and keeps the CV and the note", async () => {
    const id = await posting();
    // Closed in another way first, so an earlier yes is not taken for this one.
    const batchId = await start([await job({ postingId: id, deadline: "2020-01-01" })]);
    await runAll(batchId);
    const rowId = (await rowsOf(batchId))[0]!.id;
    await core.prepareAnyway(owner.id, rowId);
    const real = tailor.createTailoredCv;
    vi.spyOn(tailor, "createTailoredCv").mockImplementation(async (...args) => ({ ...(await real(...args)), summaryLeftOut: ["I speak six languages."] }));
    await runAll(batchId);
    const [ready] = await rowsOf(batchId);
    expect(ready!.note).toContain("Left out of your summary, because no confirmed fact supports it: “I speak six languages.”");
    await close(id);
    expect(await core.approveAll(owner, batchId, [rowId])).toMatchObject({ approved: 0 });
    await core.prepareAnyway(owner.id, rowId);
    await runAll(batchId);
    const [again] = await rowsOf(batchId);
    expect(again).toMatchObject({ status: "needs_review", ruledOut: false, note: ready!.note });
    expect(again!.cv!.id).toBe(ready!.cv!.id);
    expect(await apps()).toHaveLength(1);
    await core.approve(owner, rowId);
  });

  it("keeps the note when an attempt stops after the CV was made", async () => {
    const batchId = await start([await job()], { withCoverLetter: true });
    const real = tailor.createTailoredCv;
    vi.spyOn(tailor, "createTailoredCv").mockImplementation(async (...args) => ({ ...(await real(...args)), summaryLeftOut: ["I speak six languages."] }));
    await runAll(batchId);
    // As if the request had died just before the last step.
    await db().update(preparations).set({ status: "preparing", startedAt: new Date(Date.now() - 4 * 60_000) }).where(eq(preparations.batchId, batchId));
    await prepareNext(owner, batchId);
    expect(await rowsOf(batchId)).toMatchObject([{ status: "needs_review", note: expect.stringContaining("six languages") }]);
  });

  it("still says it closed after the approval, and gives the job page the same dates", async () => {
    const id = await posting();
    const jobId = await job({ postingId: id });
    const batchId = await start([jobId]);
    await runAll(batchId);
    const rowId = (await rowsOf(batchId))[0]!.id;
    await core.approve(owner, rowId);
    await close(id);
    const [row] = await rowsOf(batchId);
    expect(row).toMatchObject({ status: "awaiting_user_submission" });
    expect(row!.posting!.closedAt).toBeInstanceOf(Date);
    expect(await postingOf(id)).toEqual(row!.posting);
    expect(await postingOf(null)).toBeNull();
  });
});
