import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { cvVersions, db, jobs, messages } from "@/db";
import { createApplication, getOwnedApplication } from "@/server/applications/core";
import { getApplication, getDashboard, listApplications, listCvChoices, listHistory } from "@/server/applications/queries";
import { editApplicationSchema, newApplicationSchema } from "@/server/applications/schemas";
import { addApplication, completeNextAction, correctStage, deleteApplication, editApplication, linkCv, moveStage, setNextAction } from "@/server/applications/service";
import { addMessage } from "@/server/messages/service";
import { createTestUser, describeDb } from "./helpers";

const fields = { company: "Acme", roleTitle: "Analyst", location: "", deadline: "", nextAction: "", nextActionDue: "", submittedOn: "", notes: "" };

describeDb("applications", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));

  const add = (over = {}) => addApplication(owner, newApplicationSchema.parse({ ...fields, stage: "preparing", ...over }));
  const cvOf = async (userId: string, name = "CV") => (await db().insert(cvVersions).values({ userId, name }).returning())[0]!.id;

  it("saves, edits and reads back every field", async () => {
    const id = await add({ stage: "submitted", submittedOn: "2026-01-02", deadline: "2026-01-05", notes: "Met at a fair" });
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ stage: "submitted", submittedOn: "2026-01-02", deadline: "2026-01-05", notes: "Met at a fair" });
    await editApplication(owner, editApplicationSchema.parse({ ...fields, id, company: "Bintang", location: "Jakarta", nextAction: "Call", nextActionDue: "2027-01-02" }));
    expect((await getApplication(owner.id, id))?.application).toMatchObject({
      company: "Bintang",
      location: "Jakarta",
      nextAction: "Call",
      nextActionDue: "2027-01-02",
      deadline: null,
      submittedOn: null,
      stage: "submitted",
    });
    expect((await listApplications(owner.id)).map((a) => a.id)).toContain(id);
  });

  it("refuses bad dates and a due date without an action", () => {
    expect(newApplicationSchema.safeParse({ ...fields, stage: "preparing", deadline: "0202-01-01" }).success).toBe(false);
    expect(newApplicationSchema.safeParse({ ...fields, stage: "preparing", deadline: "2027-02-31" }).success).toBe(false);
    expect(newApplicationSchema.safeParse({ ...fields, stage: "preparing", nextActionDue: "2027-02-01" }).success).toBe(false);
    expect(newApplicationSchema.safeParse({ ...fields, stage: "preparing", company: "  " }).success).toBe(false);
  });

  it("refuses a submitted date in the future", () => expect(add({ stage: "submitted", submittedOn: "2099-01-01" })).rejects.toThrow("future"));

  it("needs the person to confirm a submission", async () => {
    const id = await add();
    await expect(moveStage(owner, { id, from: "preparing", to: "submitted", submittedByMe: false })).rejects.toThrow("submitted it yourself");
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ stage: "preparing" });
    await moveStage(owner, { id, from: "preparing", to: "submitted", submittedByMe: true });
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ stage: "submitted" });
  });

  it("clears the submitted date when a correction says it was never sent", async () => {
    const id = await add();
    await moveStage(owner, { id, from: "preparing", to: "submitted", submittedByMe: true });
    await correctStage(owner, { id, from: "submitted", to: "preparing", note: "Wrong row" });
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ stage: "preparing", submittedOn: null });
    expect((await listHistory(owner.id, id))[0]).toMatchObject({ type: "stage_corrected", fromStage: "submitted", toStage: "preparing", note: "Wrong row" });
  });

  it("completes a next action once and keeps it in the history", async () => {
    const id = await add();
    await setNextAction(owner, { id, nextAction: "Email Rina", nextActionDue: "2027-01-02" });
    const results = await Promise.allSettled([completeNextAction(owner, id), completeNextAction(owner, id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ nextAction: "", nextActionDue: null });
    expect((await listHistory(owner.id, id)).filter((e) => e.type === "note")).toMatchObject([{ note: "Done: Email Rina" }]);
  });

  it("links and removes a CV version, and refuses someone else's", async () => {
    const [id, mine, theirs] = await Promise.all([add(), cvOf(owner.id, "Consulting CV"), cvOf(stranger.id)]);
    await linkCv(owner, { id, cvVersionId: mine });
    await linkCv(owner, { id, cvVersionId: mine });
    expect((await getApplication(owner.id, id))?.cv).toEqual({ id: mine, name: "Consulting CV" });
    await expect(linkCv(owner, { id, cvVersionId: theirs })).rejects.toThrow("no longer exists");
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ cvVersionId: mine });
    await linkCv(owner, { id, cvVersionId: null });
    expect((await listHistory(owner.id, id)).filter((e) => e.type === "cv_linked").map((e) => e.note)).toEqual(["Removed the linked CV", "Linked the CV “Consulting CV”"]);
    expect((await listCvChoices(owner.id)).map((c) => c.id)).not.toContain(theirs);
  });

  it("deletes the application with its messages and frees the job", async () => {
    const [job] = await db().insert(jobs).values({ userId: owner.id, source: "manual", dedupeKey: "del" }).returning();
    const jobStatus = async () => (await db().select().from(jobs).where(eq(jobs.id, job!.id)))[0]!.status;
    const [first, second] = [
      await createApplication(owner.id, { company: "A", roleTitle: "B", jobId: job!.id }),
      await createApplication(owner.id, { company: "A", roleTitle: "C", jobId: job!.id }),
    ];
    const messageId = await addMessage(owner, { applicationId: first, channel: "email", sender: "", subject: "", body: "Hello", receivedOn: null });
    await deleteApplication(owner, first);
    expect(await getOwnedApplication(owner.id, first)).toBeNull();
    expect(await listHistory(owner.id, first)).toEqual([]);
    expect(await db().select().from(messages).where(eq(messages.id, messageId))).toEqual([]);
    expect(await jobStatus()).toBe("applied");
    await deleteApplication(owner, second);
    expect(await jobStatus()).toBe("saved");
  });

  it("gives another user nothing", async () => {
    const id = await add({ nextAction: "Secret plan" });
    const theirCv = await cvOf(stranger.id);
    const attempts = [
      editApplication(stranger, editApplicationSchema.parse({ ...fields, id, company: "Hacked" })),
      setNextAction(stranger, { id, nextAction: "Hacked", nextActionDue: null }),
      completeNextAction(stranger, id),
      moveStage(stranger, { id, from: "preparing", to: "offer", submittedByMe: false }),
      correctStage(stranger, { id, from: "preparing", to: "offer", note: "x" }),
      linkCv(stranger, { id, cvVersionId: theirCv }),
      deleteApplication(stranger, id),
    ];
    expect((await Promise.allSettled(attempts)).map((r) => r.status)).toEqual(attempts.map(() => "rejected"));
    expect(await getApplication(stranger.id, id)).toBeNull();
    expect(await listHistory(stranger.id, id)).toEqual([]);
    expect((await listApplications(stranger.id)).map((a) => a.id)).not.toContain(id);
    expect((await getDashboard(stranger.id)).applications).toEqual([]);
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ company: "Acme", stage: "preparing", nextAction: "Secret plan", cvVersionId: null });
    expect(await listHistory(owner.id, id)).toHaveLength(1);
  });
});
