import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { aiRuns, applications, db, documents, jobs, profiles } from "@/db";
import { runAI } from "@/lib/ai";
import { deleteAllObjects, documentKey, getObject, putObject } from "@/lib/storage";
import { removeAccount } from "@/server/account/remove";
import { hasSampleData, loadSampleData, removeSampleData } from "@/server/account/sample";
import { startApplication, updateJob } from "@/server/jobs/core";
import { createTestUser, describeDb } from "./helpers";

describeDb("review findings", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    owner = await createTestUser();
  });
  afterAll(() => owner.cleanup());
  const appsOf = (jobId: string) => db().select().from(applications).where(eq(applications.jobId, jobId));

  it("deleting an account also removes files that have no row", async () => {
    const gone = await createTestUser();
    const [known, orphan] = [documentKey(gone.id, crypto.randomUUID()), documentKey(gone.id, crypto.randomUUID())];
    const keep = documentKey(owner.id, crypto.randomUUID());
    await Promise.all([known, orphan, keep].map((key) => putObject(key, new Uint8Array([1]), "application/pdf")));
    await db().insert(documents).values({ userId: gone.id, fileName: "a.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "x", storageKey: known });
    await removeAccount(gone.id);
    await expect(getObject(known)).rejects.toThrow();
    await expect(getObject(orphan)).rejects.toThrow();
    expect(await getObject(keep)).toEqual(new Uint8Array([1]));
    expect(await db().select().from(profiles).where(eq(profiles.userId, gone.id))).toEqual([]);
    await deleteAllObjects(owner.id);
  });

  it("an application started from a sample job is a sample, made once, and removed with the rest", async () => {
    await loadSampleData(owner);
    const [job] = await db().select().from(jobs).where(and(eq(jobs.userId, owner.id), eq(jobs.status, "saved"), eq(jobs.isSample, true)));
    const ids = await Promise.all([1, 2, 3].map(() => startApplication(owner.id, { id: job!.id })));
    expect(new Set(ids).size).toBe(1);
    expect(await appsOf(job!.id)).toMatchObject([{ isSample: true }]);
    await db().delete(jobs).where(and(eq(jobs.userId, owner.id), eq(jobs.isSample, true)));
    expect(await hasSampleData(owner.id)).toBe(true);
    await removeSampleData(owner.id);
    expect(await hasSampleData(owner.id)).toBe(false);
    expect(await db().select().from(applications).where(eq(applications.userId, owner.id))).toEqual([]);
  });

  it("a corrected job deadline reaches its application, but not one the person set themselves", async () => {
    const [profile] = await db().select().from(profiles).where(eq(profiles.userId, owner.id));
    const person = { id: owner.id, profile: profile! } as Parameters<typeof updateJob>[0];
    const details = { title: "Analyst", company: "Acme", location: null, employmentType: null, salary: null, postedOn: null, url: null, description: "Text" };
    const [job] = await db().insert(jobs).values({ ...details, userId: owner.id, source: "manual", dedupeKey: "acme", deadline: "2027-01-10" }).returning();
    const id = await startApplication(owner.id, { id: job!.id });
    await updateJob(person, { ...details, id: job!.id, deadline: "2027-01-20" } as Parameters<typeof updateJob>[1]);
    expect((await appsOf(job!.id))[0]?.deadline).toBe("2027-01-20");
    await db().update(applications).set({ deadline: "2027-01-05" }).where(eq(applications.id, id));
    await updateJob(person, { ...details, id: job!.id, deadline: "2027-02-01" } as Parameters<typeof updateJob>[1]);
    expect((await appsOf(job!.id))[0]?.deadline).toBe("2027-01-05");
  });

  it("without a key, AI is reported as not configured and nothing is recorded", async () => {
    const result = await runAI(owner.id, "test", async () => "never called");
    expect(result.status).toBe("unconfigured");
    expect(await db().select().from(aiRuns).where(eq(aiRuns.userId, owner.id))).toEqual([]);
  });
});
