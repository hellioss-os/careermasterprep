import { expect, it, vi } from "vitest";
import * as core from "@/server/preparation/core";
import { savePosting } from "@/server/preparation/posting";
import { listEvents } from "@/server/preparation/queries";
import { selectionSchema } from "@/server/preparation/schemas";
import { prepareNext } from "@/server/preparation/work";
import { describeDb } from "./helpers";
import { apps, choose, cvs, freshPeople, job, owner, rowsOf, runAll, start } from "./preparation-kit";

vi.mock("@/server/preparation/posting", () => ({ savePosting: vi.fn() }));

describeDb("preparing many applications: choosing jobs and working through them", () => {
  freshPeople();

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
});
