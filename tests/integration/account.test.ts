import { eq, getTableColumns, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import { applications, careerFacts, db, documents, jobs, messages } from "@/db";
import * as schema from "@/db/schema";
import { createApplication } from "@/server/applications/core";
import { exportAccount } from "@/server/account/export";
import { hasSampleData, loadSampleData, removeSampleData } from "@/server/account/sample";
import { listConfirmedFacts } from "@/server/facts/queries";
import { createTestUser, describeDb } from "./helpers";

describeDb("account", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));

  it("adds sample data once and removes only the sample", async () => {
    const real = await createApplication(owner.id, { company: "Real Co", roleTitle: "Analyst" });
    await db().insert(messages).values({ userId: owner.id, applicationId: real, body: "a real message" });
    await loadSampleData(owner);
    await loadSampleData(owner);
    const all = await db().select().from(applications).where(eq(applications.userId, owner.id));
    expect(all).toHaveLength(3);
    expect(await hasSampleData(owner.id)).toBe(true);
    expect(await hasSampleData(stranger.id)).toBe(false);

    await removeSampleData(owner.id);
    expect((await db().select().from(applications).where(eq(applications.userId, owner.id))).map((a) => a.id)).toEqual([real]);
    expect(await db().select().from(jobs).where(eq(jobs.userId, owner.id))).toEqual([]);
    expect(await db().select().from(messages).where(eq(messages.userId, owner.id))).toHaveLength(1);
  });

  it("uses only confirmed facts, and only the owner's", async () => {
    const fact = (userId: string, title: string, status: "suggested" | "confirmed" | "rejected") => ({ userId, title, status, kind: "skill" as const });
    await db()
      .insert(careerFacts)
      .values([fact(owner.id, "Excel", "confirmed"), fact(owner.id, "SQL", "suggested"), fact(owner.id, "R", "rejected"), fact(stranger.id, "Python", "confirmed")]);
    expect((await listConfirmedFacts(owner.id)).map((f) => f.title)).toEqual(["Excel"]);
  });

  it("exports every table that belongs to a person", async () => {
    const owned = Object.entries(schema).filter(([, t]) => is(t, PgTable) && "userId" in getTableColumns(t) && t !== schema.profiles && t !== schema.aiRuns);
    expect(owned.length).toBeGreaterThan(12);
    const exported = await exportAccount(owner.id);
    for (const [name] of owned) expect(exported, name).toHaveProperty(name);
  });

  it("exports the owner's data without storage locations or other people's records", async () => {
    await db()
      .insert(documents)
      .values({ userId: owner.id, fileName: "cv.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "x", storageKey: `users/${owner.id}/secret-key` });
    const text = JSON.stringify(await exportAccount(owner.id));
    expect(text).toContain("cv.pdf");
    expect(text).not.toContain("secret-key");
    expect(text).not.toContain("Python");
    expect(text).not.toContain(stranger.id);
  });
});
