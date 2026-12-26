import "server-only";
import { and, eq } from "drizzle-orm";
import { db, dismissedPostings } from "@/db";

/** Doing it twice is harmless, and so is an id that is not theirs. */
export async function undoDismissPosting(userId: string, postingId: string) {
  await db()
    .delete(dismissedPostings)
    .where(and(eq(dismissedPostings.userId, userId), eq(dismissedPostings.postingId, postingId)));
}
