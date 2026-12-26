import { afterAll, beforeAll, expect, it } from "vitest";
import { changeStage, createApplication, getOwnedApplication } from "@/server/applications/core";
import { listHistory } from "@/server/applications/queries";
import { listMessages } from "@/server/messages/queries";
import { addMessage, approveSuggestion, deleteMessage, dismissSuggestion } from "@/server/messages/service";
import { createTestUser, describeDb } from "./helpers";

describeDb("messages", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));

  const message = (applicationId: string, body: string) => ({ applicationId, channel: "email" as const, sender: "HR", subject: "Update", body, receivedOn: "2026-01-02" });
  async function invited() {
    const applicationId = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst", stage: "submitted" });
    const id = await addMessage(owner, message(applicationId, "Hi Ayu,\nwe would like to invite you\nto interview. Regards"));
    return { applicationId, id };
  }
  const stage = async (id: string) => (await getOwnedApplication(owner.id, id))?.stage;

  it("suggests with a quote and changes nothing until approved", async () => {
    const { applicationId, id } = await invited();
    expect(await stage(applicationId)).toBe("submitted");
    expect(await listMessages(owner.id, applicationId)).toMatchObject([
      { id, suggestedStage: "interview", suggestionStatus: "pending", suggestionConfidence: "high", suggestionQuote: "Hi Ayu,\nwe would like to invite you\nto interview." },
    ]);
    await approveSuggestion(owner, { id, from: "submitted", submittedByMe: false });
    expect(await stage(applicationId)).toBe("interview");
    expect(await listMessages(owner.id, applicationId)).toMatchObject([{ suggestionStatus: "accepted" }]);
    expect((await listHistory(owner.id, applicationId))[0]).toMatchObject({ type: "stage_changed", toStage: "interview", messageId: id });
  });

  it("moves once when approved twice", async () => {
    const { applicationId, id } = await invited();
    const approve = () => approveSuggestion(owner, { id, from: "submitted", submittedByMe: false });
    const results = await Promise.allSettled([approve(), approve()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(approve()).rejects.toThrow("already answered");
    expect((await listHistory(owner.id, applicationId)).filter((e) => e.type === "stage_changed")).toHaveLength(1);
  });

  it("fails politely when the stage has moved on, on a stale page and on a fresh one", async () => {
    const { applicationId, id } = await invited();
    await changeStage(owner, { applicationId, from: "submitted", to: "offer" });
    await expect(approveSuggestion(owner, { id, from: "submitted", submittedByMe: false })).rejects.toThrow("already at Offer");
    await expect(approveSuggestion(owner, { id, from: "offer", submittedByMe: false })).rejects.toThrow("no longer applies");
    expect(await stage(applicationId)).toBe("offer");
  });

  it("dismisses once, after which it cannot be approved", async () => {
    const { applicationId, id } = await invited();
    await dismissSuggestion(owner, id);
    await expect(dismissSuggestion(owner, id)).rejects.toThrow("already answered");
    await expect(approveSuggestion(owner, { id, from: "submitted", submittedByMe: false })).rejects.toThrow("already answered");
    expect(await stage(applicationId)).toBe("submitted");
  });

  it("asks for confirmation before a suggestion marks an application submitted", async () => {
    const applicationId = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst" });
    const id = await addMessage(owner, message(applicationId, "We have received your application."));
    await expect(approveSuggestion(owner, { id, from: "preparing", submittedByMe: false })).rejects.toThrow("submitted it yourself");
    await approveSuggestion(owner, { id, from: "preparing", submittedByMe: true });
    expect(await stage(applicationId)).toBe("submitted");
  });

  it("saves a message without a signal and makes no suggestion", async () => {
    const applicationId = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst" });
    const id = await addMessage(owner, message(applicationId, "We are moving forward with your application."));
    expect(await listMessages(owner.id, applicationId)).toMatchObject([{ suggestionStatus: "none", suggestedStage: null }]);
    await expect(approveSuggestion(owner, { id, from: "preparing", submittedByMe: false })).rejects.toThrow("no longer exists");
    await deleteMessage(owner, id);
    expect(await listMessages(owner.id, applicationId)).toEqual([]);
  });

  it("gives another user nothing", async () => {
    const { applicationId, id } = await invited();
    const attempts = [
      addMessage(stranger, message(applicationId, "x")),
      approveSuggestion(stranger, { id, from: "submitted", submittedByMe: false }),
      dismissSuggestion(stranger, id),
      deleteMessage(stranger, id),
    ];
    expect((await Promise.allSettled(attempts)).map((r) => r.status)).toEqual(attempts.map(() => "rejected"));
    expect(await listMessages(stranger.id, applicationId)).toEqual([]);
    expect(await listMessages(owner.id, applicationId)).toMatchObject([{ suggestionStatus: "pending" }]);
    expect(await stage(applicationId)).toBe("submitted");
  });
});
