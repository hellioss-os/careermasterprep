import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { applicationEvents, applications, db, jobs } from "@/db";
import { changeStage, createApplication, getOwnedApplication } from "@/server/applications/core";
import { createTestUser, describeDb } from "./helpers";

describeDb("applications core", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));

  const events = (id: string) => db().select().from(applicationEvents).where(eq(applicationEvents.applicationId, id));

  it("creates an application with its first history entry", async () => {
    const id = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst" });
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ company: "Acme", stage: "preparing" });
    expect(await events(id)).toMatchObject([{ type: "created", toStage: "preparing" }]);
  });

  it("hides an application from everyone but its owner", async () => {
    const id = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst" });
    expect(await getOwnedApplication(stranger.id, id)).toBeNull();
    await expect(changeStage(stranger, { applicationId: id, from: "preparing", to: "offer" })).rejects.toThrow("no longer exists");
    expect(await getOwnedApplication(owner.id, id)).toMatchObject({ stage: "preparing" });
  });

  it("refuses to link someone else's job", async () => {
    const [job] = await db().insert(jobs).values({ userId: stranger.id, source: "manual", dedupeKey: "x" }).returning();
    await expect(createApplication(owner.id, { company: "A", roleTitle: "B", jobId: job!.id })).rejects.toThrow("no longer exists");
  });

  it("records a move, sets the submitted date, and keeps history on a correction", async () => {
    const id = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst" });
    await changeStage(owner, { applicationId: id, from: "preparing", to: "submitted" });
    expect((await getOwnedApplication(owner.id, id))?.submittedOn).toMatch(/^\d{4}-\d\d-\d\d$/);
    await changeStage(owner, { applicationId: id, from: "submitted", to: "preparing", correction: true, note: "Clicked too early" });
    const types = (await events(id)).map((e) => e.type).sort();
    expect(types).toEqual(["created", "stage_changed", "stage_corrected"]);
  });

  it("moves once when the same change is sent twice at the same time", async () => {
    const id = await createApplication(owner.id, { company: "Acme", roleTitle: "Analyst" });
    const move = () => changeStage(owner, { applicationId: id, from: "preparing", to: "submitted" });
    const results = await Promise.allSettled([move(), move(), move()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await events(id)).toHaveLength(2);
  });

  it("deletes everything when the owner goes", async () => {
    const temp = await createTestUser();
    const id = await createApplication(temp.id, { company: "Acme", roleTitle: "Analyst" });
    await temp.cleanup();
    expect(await db().select().from(applications).where(eq(applications.id, id))).toEqual([]);
    expect(await events(id)).toEqual([]);
  });
});
