import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { excerptJobs, recordsOf, saveFullText } from "@/app/(app)/jobs/posting";
import { db, jobs, postings, profiles } from "@/db";
import { savePosting } from "@/server/discovery/core";
import { createTestUser, describeDb } from "./helpers";

const FULL = `Junior Analyst in Singapore. You will build market models and prepare client reports with the team. ${"You need strong Excel and clear English. ".repeat(6)}We offer visa sponsorship for this role.`;

describeDb("the full text of a vacancy found through search", () => {
  let mine: Awaited<ReturnType<typeof createTestUser>>, other: typeof mine;
  const [employer, board] = [crypto.randomUUID(), crypto.randomUUID()];
  const person = async (id: string) => ({ id, profile: (await db().select().from(profiles).where(eq(profiles.userId, id)))[0]! });
  const jobOf = async (id: string) => (await db().select().from(jobs).where(eq(jobs.id, id)))[0]!;

  beforeAll(async () => {
    [mine, other] = await Promise.all([createTestUser(), createTestUser()]);
    // Last seen long ago, so no list ever shows them, while they can still be saved.
    const row = { board: "test-text", title: "Test role", company: "Test (made up)", countries: ["SG"], sponsorship: { status: "unknown" as const, evidence: [] }, lastSeenAt: new Date("2020-01-01") };
    await db().insert(postings).values({ ...row, id: employer, adapter: "careers", externalId: employer, url: "https://example.com/own", description: "The employer’s own page.", dedupeKey: employer });
    await db().insert(postings).values({ ...row, id: board, adapter: "search", externalId: board, url: "https://example.com/board", platform: "linkedin", via: "search", textKind: "snippet", verification: "unverified", description: "Test role. Apply now.", dedupeKey: board });
  });
  afterAll(async () => {
    await Promise.all([mine.cleanup(), other.cleanup()]);
    await db().delete(postings).where(inArray(postings.id, [employer, board]));
  });

  it("asks for it, stores it once, and reads sponsorship from it", async () => {
    const id = await savePosting(mine.id, board);
    expect([...(await excerptJobs(mine.id))]).toEqual([[id, { site: "LinkedIn", href: "https://example.com/board" }]]);
    expect((await excerptJobs(other.id)).size).toBe(0);
    await expect(saveFullText(await person(other.id), id, FULL)).rejects.toThrow("no longer exists");
    expect((await jobOf(id)).description).toBe("Test role. Apply now.");

    await saveFullText(await person(mine.id), id, FULL);
    const job = await jobOf(id);
    expect(job).toMatchObject({ description: FULL, source: "text", sponsorship: { status: "explicit" } });
    expect(job.sponsorship!.evidence[0]!.sourceName).toBe("Text you pasted from LinkedIn");
    expect((await excerptJobs(mine.id)).size).toBe(0);
    await saveFullText(await person(mine.id), id, `Something else. ${FULL}`);
    expect((await jobOf(id)).description).toBe(FULL);
  });

  it("finds every place of one vacancy from any of them, the employer’s first", async () => {
    await db().update(postings).set({ duplicateOf: employer }).where(eq(postings.id, board));
    for (const from of [employer, board]) expect((await recordsOf(from)).map((r) => r.id)).toEqual([employer, board]);
    expect(await recordsOf(null)).toEqual([]);
  });
});
