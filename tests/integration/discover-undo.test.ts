import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { undoDismissPosting } from "@/app/(app)/jobs/discover/undo";
import { db, dismissedPostings, postings } from "@/db";
import { createTestUser, describeDb } from "./helpers";

describeDb("undoing a dismissal", () => {
  let mine: Awaited<ReturnType<typeof createTestUser>>, other: typeof mine;
  const postingId = crypto.randomUUID();
  const rows = (userId: string) => db().select().from(dismissedPostings).where(and(eq(dismissedPostings.userId, userId), eq(dismissedPostings.postingId, postingId)));

  beforeAll(async () => {
    [mine, other] = await Promise.all([createTestUser(), createTestUser()]);
    // Closed from the start, so no list ever shows it.
    await db().insert(postings).values({ id: postingId, adapter: "greenhouse", board: "test-undo", externalId: postingId, title: "Test role", company: "Test (made up)", url: "https://example.com/1", description: "", sponsorship: { status: "unknown", evidence: [] }, dedupeKey: postingId, closedAt: new Date() });
    await db().insert(dismissedPostings).values([{ userId: mine.id, postingId }, { userId: other.id, postingId }]);
  });
  afterAll(async () => {
    await Promise.all([mine.cleanup(), other.cleanup()]);
    await db().delete(postings).where(eq(postings.id, postingId));
  });

  it("removes only this person's dismissal, and may be repeated", async () => {
    await undoDismissPosting(mine.id, postingId);
    await undoDismissPosting(mine.id, postingId);
    expect(await rows(mine.id)).toHaveLength(0);
    expect(await rows(other.id)).toHaveLength(1);
  });
});
