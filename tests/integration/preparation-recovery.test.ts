import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { db, jobs, preparationEvents } from "@/db";
import { REASON_GAP } from "@/lib/preparation/letter";
import * as core from "@/server/preparation/core";
import { prepareNext } from "@/server/preparation/work";
import * as tailor from "@/server/cv/tailor";
import { describeDb } from "./helpers";
import { cvs, freshPeople, job, owner, rowsOf, runAll, start } from "./preparation-kit";

describeDb("preparing many applications: problems, letters and limits", () => {
  freshPeople();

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
    expect(await rowsOf(batchId)).toMatchObject([{ status: "awaiting_user_submission", anywayAt: expect.any(Date) }]);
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

  it("stops at the daily limit and keeps the rest waiting", async () => {
    const batchId = await start([await job()]);
    const [row] = await rowsOf(batchId);
    await db().insert(preparationEvents).values(Array.from({ length: 60 }, () => ({ userId: owner.id, preparationId: row!.id, actor: "app" as const, toStatus: "preparing" as const })));
    expect(await prepareNext(owner, batchId)).toMatchObject({ state: "limited" });
    expect(await rowsOf(batchId)).toMatchObject([{ status: "queued" }]);
  });
});
