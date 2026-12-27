import "server-only";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, dismissedPostings, jobs, postings, profiles } from "@/db";
import { UserError } from "@/lib/errors";
import { onlyExcerpt } from "@/lib/jobs/excerpt";
import { assessWithRules, createJob } from "@/server/jobs/core";
import { leaderOf } from "./consolidate";

const GONE = "That vacancy is no longer listed.";

/**
 * Copies a vacancy into the person's own jobs and returns the job. Whichever of its records is asked for, the one that
 * stands for the vacancy is saved, and saving it again returns the same job.
 */
export async function savePosting(userId: string, postingId: string): Promise<string> {
  const [posting, [profile]] = await Promise.all([leaderOf(postingId), db().select().from(profiles).where(eq(profiles.userId, userId))]);
  if (!posting) throw new UserError(GONE);
  if (!profile) throw new UserError("Your profile could not be found. Sign in again.");
  const mine = (id: string) => and(eq(jobs.id, id), eq(jobs.userId, userId));
  const keep = { postingId: posting.id, sponsorship: posting.sponsorship };

  // The same vacancy on two boards is one job, also when it was saved before the two were linked. On one board, two
  // records with one title are two vacancies.
  const [earlier] = await db()
    .select({ id: jobs.id, status: jobs.status })
    .from(jobs)
    .innerJoin(postings, eq(postings.id, jobs.postingId))
    .where(and(eq(jobs.userId, userId), or(inArray(postings.id, [posting.id, postingId]), eq(postings.duplicateOf, posting.id), and(eq(postings.dedupeKey, posting.dedupeKey), or(ne(postings.adapter, posting.adapter), ne(postings.board, posting.board))))))
    .orderBy(jobs.createdAt)
    .limit(1);
  if (earlier) {
    if (earlier.status === "dismissed") await db().update(jobs).set({ status: "saved" }).where(mine(earlier.id));
    await fillExcerpts(eq(jobs.id, earlier.id));
    return earlier.id;
  }
  if (posting.closedAt) throw new UserError("This vacancy is no longer on the list, so it was not saved.");

  const person = { id: userId, profile };
  const { title, company, location, employmentType, postedOn, deadline, description } = posting;
  // The employer's own address when it is known. For a search result this is the page of the job board.
  const url = posting.applyUrl ?? posting.url;
  const result = await createJob(person, { source: "url", title, company, location, employmentType, salary: null, postedOn, deadline, url, description, allowSimilar: true });
  const [job] = await db().select({ status: jobs.status, description: jobs.description, deadline: jobs.deadline }).from(jobs).where(mine(result.id));
  if (!job) throw new Error("The saved job was not found");
  if (result.status === "created") {
    await db()
      .update(jobs)
      .set({ ...keep, fetchedAt: posting.lastSeenAt })
      .where(mine(result.id));
    return result.id;
  }
  // They had added this link themselves. Their own entries stay, and only what is missing is filled in.
  await db()
    .update(jobs)
    .set({ ...keep, ...(job.status === "dismissed" && { status: "saved" as const }), ...(!job.description && { description }), ...(!job.deadline && { deadline }) })
    .where(mine(result.id));
  if (!job.description) await assessWithRules(person, result.id);
  return result.id;
}

const leader = alias(postings, "leader");
/**
 * Jobs that were saved with the few words of a search result get the whole text once the employer's own page is known,
 * and are judged again. A text the person added themselves stays.
 */
export async function fillExcerpts(which?: ReturnType<typeof eq>): Promise<number> {
  const rows = await db()
    .select({ job: { id: jobs.id, source: jobs.source, description: jobs.description, deadline: jobs.deadline, postedOn: jobs.postedOn }, excerpt: { textKind: postings.textKind, description: postings.description }, full: { description: leader.description, sponsorship: leader.sponsorship, deadline: leader.deadline, postedOn: leader.postedOn, lastSeenAt: leader.lastSeenAt }, profile: profiles })
    .from(jobs)
    .innerJoin(postings, eq(postings.id, jobs.postingId))
    .innerJoin(leader, eq(leader.id, postings.duplicateOf))
    .innerJoin(profiles, eq(profiles.userId, jobs.userId))
    .where(and(eq(postings.textKind, "snippet"), eq(leader.textKind, "full"), sql`${leader.description} <> ''`, which))
    .limit(200);
  let filled = 0;
  for (const { job, excerpt, full, profile } of rows) {
    if (!onlyExcerpt(job, excerpt)) continue;
    await db()
      .update(jobs)
      .set({ description: full.description, sponsorship: full.sponsorship, deadline: job.deadline ?? full.deadline, postedOn: job.postedOn ?? full.postedOn, fetchedAt: full.lastSeenAt })
      .where(and(eq(jobs.id, job.id), eq(jobs.userId, profile.userId), eq(jobs.description, job.description)));
    await assessWithRules({ id: profile.userId, profile }, job.id);
    filled++;
  }
  return filled;
}

/** Hides a vacancy from this person's list. Nobody else is affected. */
export async function dismissPosting(userId: string, postingId: string): Promise<void> {
  const [posting] = await db().select({ id: postings.id }).from(postings).where(eq(postings.id, postingId));
  if (!posting) throw new UserError(GONE);
  await db().insert(dismissedPostings).values({ userId, postingId }).onConflictDoNothing();
}
