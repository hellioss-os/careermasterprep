import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { cvVersions, db, jobs, messages } from "@/db";
import { createApplication, getOwnedApplication } from "@/server/applications/core";
import { getApplication, getDashboard, listApplications, listCvChoices, listHistory } from "@/server/applications/queries";
import { editApplicationSchema,
  moveStageSchema, newApplicationSchema } from "@/server/applications/schemas";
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
  const savedAt = async (id: string) => (await getOwnedApplication(owner.id, id))!.updatedAt.toISOString();
  const cvOf = async (userId: string, name = "CV") => (await db().insert(cvVersions).values({ userId, name }).returning())[0]!.id;

  it("saves, edits and reads back every field", async () => {
    const id = await add({ stage: "submitted", submittedOn: "2026-01-02", deadline: "2026-01-05", notes: "Met at a fair" });
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ stage: "submitted", submittedOn: "2026-01-02", deadline: "2026-01-05", notes: "Met at a fair" });
    await editApplication(owner, editApplicationSchema.parse({ ...fields, id, updatedAt: await savedAt(id), company: "Bintang", location: "Jakarta", nextAction: "Call", nextActionDue: "2027-01-02" }));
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

  it("records the date the person gives, and never makes one up", async () => {
    const [dated, unknown] = await Promise.all([add(), add()]);
    await moveStage(owner, moveStageSchema.parse({ id: dated, from: "preparing", to: "submitted", submittedByMe: true, submittedOn: "2026-12-01" }));
    await moveStage(owner, moveStageSchema.parse({ id: unknown, from: "preparing", to: "submitted", submittedByMe: true, submittedOn: "" }));
    expect((await getOwnedApplication(owner.id, dated))?.submittedOn).toBe("2026-12-01");
    expect((await getOwnedApplication(owner.id, unknown))?.submittedOn).toBeNull();
    // A wrong move back and its correction: the real date stays in the history, and today is not put in its place.
    await moveStage(owner, moveStageSchema.parse({ id: dated, from: "submitted", to: "preparing" }));
    await correctStage(owner, { id: dated, from: "preparing", to: "submitted", note: "Wrong button" });
    expect((await getOwnedApplication(owner.id, dated))?.submittedOn).toBeNull();
    expect((await listHistory(owner.id, dated)).map((e) => e.note).join(" ")).toContain("1 Dec 2026");
    await expect(moveStage(owner, moveStageSchema.parse({ id: dated, from: "submitted", to: "submitted", submittedByMe: true, submittedOn: "2099-01-01" }))).rejects.toThrow("future");
  });

  it("does not save an old edit form over newer changes", async () => {
    const id = await add({ nextAction: "Call" });
    const opened = await savedAt(id);
    await completeNextAction(owner, { id, nextAction: "Call" });
    await expect(editApplication(owner, editApplicationSchema.parse({ ...fields, id, updatedAt: opened, nextAction: "Call" }))).rejects.toThrow("changed somewhere else");
    expect((await getOwnedApplication(owner.id, id))?.nextAction).toBe("");
  });

  it("keeps the submitted date when the form did not show it", async () => {
    const id = await add({ stage: "submitted", submittedOn: "2026-01-02" });
    const { submittedOn: _hidden, ...rest } = fields;
    await editApplication(owner, editApplicationSchema.parse({ ...rest, id, updatedAt: await savedAt(id) }));
    expect((await getOwnedApplication(owner.id, id))?.submittedOn).toBe("2026-01-02");
  });

  it("ticks off only the action the page showed", async () => {
    const id = await add({ nextAction: "Email Rina" });
    await setNextAction(owner, { id, nextAction: "Call Budi", nextActionDue: null });
    await expect(completeNextAction(owner, { id, nextAction: "Email Rina" })).rejects.toThrow("has changed");
    expect((await getOwnedApplication(owner.id, id))?.nextAction).toBe("Call Budi");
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
    const results = await Promise.allSettled([completeNextAction(owner, { id, nextAction: "Email Rina" }), completeNextAction(owner, { id, nextAction: "Email Rina" })]);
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
      editApplication(stranger, editApplicationSchema.parse({ ...fields, id, updatedAt: new Date().toISOString(), company: "Hacked" })),
      setNextAction(stranger, { id, nextAction: "Hacked", nextActionDue: null }),
      completeNextAction(stranger, { id, nextAction: "" }),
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
