import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { applicationEvents, db, preparationBatches } from "@/db";
import { changeStage, getOwnedApplication } from "@/server/applications/core";
import { getDashboard } from "@/server/applications/queries";
import { correctStage, deleteApplication, moveStage } from "@/server/applications/service";
import * as core from "@/server/preparation/core";
import { getBatch, listBatches, listEvents, loadPreparations } from "@/server/preparation/queries";
import { sentSchema } from "@/server/preparation/schemas";
import { prepareNext } from "@/server/preparation/work";
import { describeDb } from "./helpers";
import { choose, freshPeople, job, owner, prepared, rowsOf, runAll, start, statusOf, stranger } from "./preparation-kit";

describeDb("preparing many applications: approving, sending and privacy", () => {
  freshPeople();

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
