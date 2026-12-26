import { eq, sql } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { applications, db, preparations } from "@/db";
import * as core from "@/server/preparation/core";
import { prepareNext } from "@/server/preparation/work";
import * as tailor from "@/server/cv/tailor";
import { describeDb } from "./helpers";
import { apps, cvs, freshPeople, job, owner, rowsOf, runAll, start } from "./preparation-kit";

describeDb("preparing many applications: stopping, resuming and repeats", () => {
  freshPeople();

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
});
