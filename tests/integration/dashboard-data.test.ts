import { afterAll, beforeAll, expect, it } from "vitest";
import { db, interviewFeedback, interviewSessions, jobs } from "@/db";
import { createApplication } from "@/server/applications/core";
import { getDashboard } from "@/server/applications/queries";
import { addMessage } from "@/server/messages/service";
import { createTestUser, describeDb } from "./helpers";

describeDb("dashboard data", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));

  it("is empty for a new account", async () => {
    expect(await getDashboard(owner.id)).toEqual({ applications: [], suggestions: [], savedJobs: [], savedCount: 0, batches: [], sendFrom: {}, sessions: [], hasJob: false, hasDocument: false });
  });

  it("brings the person's own records together and nobody else's", async () => {
    const [open, used] = await db()
      .insert(jobs)
      .values([
        { userId: owner.id, source: "manual", dedupeKey: "open", title: "Open" },
        { userId: owner.id, source: "manual", dedupeKey: "used", title: "Used" },
        { userId: owner.id, source: "manual", dedupeKey: "no", title: "Dismissed", status: "dismissed" },
      ])
      .returning();
    const applicationId = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst", stage: "submitted", jobId: used!.id });
    const messageId = await addMessage(owner, { applicationId, channel: "email", sender: "", subject: "", body: "Your case interview is on Monday.", receivedOn: null });
    const [session] = await db()
      .insert(interviewSessions)
      .values({ userId: owner.id, applicationId, kind: "case", scriptId: "x", status: "completed", state: { step: 0, disclosedExhibits: [], followUps: 0 } })
      .returning();
    await db().insert(interviewFeedback).values({ sessionId: session!.id, userId: owner.id, engine: "rules", overall: 3.4, summary: "", scores: [] });

    const mine = await getDashboard(owner.id);
    expect(mine.savedJobs.map((j) => j.id)).toEqual([open!.id]);
    expect(mine.savedCount).toBe(1);
    expect(mine.suggestions).toEqual([{ messageId, applicationId, stage: "interview" }]);
    expect(mine.sessions).toMatchObject([{ id: session!.id, company: "Acme", engine: "rules" }]);
    expect(mine.sessions[0]!.overall).toBeCloseTo(3.4);
    expect(mine.hasJob).toBe(true);
    expect(await getDashboard(stranger.id)).toMatchObject({ applications: [], suggestions: [], savedJobs: [], sessions: [], hasJob: false });
  });
});
