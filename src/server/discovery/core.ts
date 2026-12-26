import "server-only";
import { and, eq, or } from "drizzle-orm";
import { db, dismissedPostings, jobs, postings, profiles } from "@/db";
import { UserError } from "@/lib/errors";
import { assessWithRules, createJob } from "@/server/jobs/core";

const GONE = "That vacancy is no longer listed.";

async function findPosting(postingId: string) {
  const [posting] = await db().select().from(postings).where(eq(postings.id, postingId));
  if (!posting) throw new UserError(GONE);
  return posting;
}

/** Copies a vacancy into the person's own jobs and returns the job. Saving it again returns the same job. */
export async function savePosting(userId: string, postingId: string): Promise<string> {
  const [posting, [profile]] = await Promise.all([findPosting(postingId), db().select().from(profiles).where(eq(profiles.userId, userId))]);
  if (!profile) throw new UserError("Your profile could not be found. Sign in again.");
  const mine = (id: string) => and(eq(jobs.id, id), eq(jobs.userId, userId));
  const keep = { postingId: posting.id, sponsorship: posting.sponsorship };

  // The same vacancy on two boards is one job.
  const [earlier] = await db()
    .select({ id: jobs.id, status: jobs.status, postingId: jobs.postingId })
    .from(jobs)
    .innerJoin(postings, eq(postings.id, jobs.postingId))
    .where(and(eq(jobs.userId, userId), or(eq(postings.id, posting.id), eq(postings.dedupeKey, posting.dedupeKey))))
    .limit(1);
  if (earlier) {
    if (earlier.status === "dismissed") await db().update(jobs).set({ status: "saved" }).where(mine(earlier.id));
    return earlier.id;
  }
  if (posting.closedAt) throw new UserError("This vacancy is no longer on the list, so it was not saved.");

  const person = { id: userId, profile };
  const { title, company, location, employmentType, postedOn, url, description } = posting;
  const result = await createJob(person, { source: "url", title, company, location, employmentType, salary: null, postedOn, deadline: null, url, description, allowSimilar: true });
  const [job] = await db().select({ status: jobs.status, description: jobs.description }).from(jobs).where(mine(result.id));
  if (!job) throw new Error("The saved job was not found");
  if (result.status === "created") {
    await db()
      .update(jobs)
      .set({ ...keep, fetchedAt: posting.lastSeenAt })
      .where(mine(result.id));
    return result.id;
  }
  // They had added this link themselves. Their own entries stay, and only the missing text is filled in.
  await db()
    .update(jobs)
    .set({ ...keep, ...(job.status === "dismissed" && { status: "saved" as const }), ...(!job.description && { description }) })
    .where(mine(result.id));
  if (!job.description) await assessWithRules(person, result.id);
  return result.id;
}

/** Hides a vacancy from this person's list. Nobody else is affected. */
export async function dismissPosting(userId: string, postingId: string): Promise<void> {
  await findPosting(postingId);
  await db().insert(dismissedPostings).values({ userId, postingId }).onConflictDoNothing();
}
