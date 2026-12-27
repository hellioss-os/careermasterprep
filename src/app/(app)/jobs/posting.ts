import "server-only";
import { and, eq, isNotNull, or, sql } from "drizzle-orm";
import { db, jobs, postings } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { todayIn } from "@/lib/dates";
import { readSponsorship } from "@/lib/discovery/sponsorship";
import { PLATFORM_LABELS } from "@/lib/domain/discovery";
import type { Sponsorship } from "@/lib/domain/mobility";
import { UserError } from "@/lib/errors";
import { excerptFrom, webLink } from "./discover/view";
import { assessWithRules } from "@/server/jobs/core";
import { getOwnedJob } from "@/server/jobs/queries";
import { onlyExcerpt, type ExcerptFrom } from "@/lib/jobs/excerpt";

/** The person's jobs that hold only a search excerpt, so making a CV from them would be guesswork. */
export async function excerptJobs(userId: string): Promise<Map<string, ExcerptFrom>> {
  const rows = await db()
    .select({ id: jobs.id, source: jobs.source, description: jobs.description, textKind: postings.textKind, excerpt: postings.description, platform: postings.platform, url: postings.url })
    .from(jobs)
    .innerJoin(postings, eq(postings.id, jobs.postingId))
    .where(and(eq(jobs.userId, userId), isNotNull(jobs.postingId), eq(postings.textKind, "snippet")));
  return new Map(rows.filter((r) => onlyExcerpt(r, { textKind: r.textKind, description: r.excerpt })).map((r) => [r.id, excerptFrom(r)]));
}

/** Every public record of one vacancy, the one that stands for it first. Empty for a job that did not come from the list. */
export async function recordsOf(postingId: string | null) {
  if (!postingId) return [];
  const lead = sql`(select coalesce(p.duplicate_of, p.id) from ${postings} p where p.id = ${postingId})`;
  return db()
    .select({
      id: postings.id, platform: postings.platform, via: postings.via, url: postings.url, applyUrl: postings.applyUrl, verification: postings.verification, verifiedAt: postings.verifiedAt, textKind: postings.textKind, description: postings.description,
      deadline: postings.deadline, closedAt: postings.closedAt, lastSeenAt: postings.lastSeenAt,
    })
    .from(postings)
    .where(or(eq(postings.id, lead), eq(postings.duplicateOf, lead)))
    .orderBy(sql`${postings.duplicateOf} is not null`, sql`${postings.lastSeenAt} desc`);
}

/** What the pasted text says wins. When it says nothing, what was known before stays. */
function mergeSponsorship(before: Sponsorship | null, read: Sponsorship): Sponsorship {
  if (read.status !== "unknown" || !before) return read;
  return { status: before.status, evidence: [...before.evidence, ...read.evidence].slice(0, 8) };
}

/** Puts the text a person pasted in the place of a search excerpt. A text that is already complete is left alone. */
export async function saveFullText(user: Pick<CurrentUser, "id" | "profile">, jobId: string, text: string): Promise<void> {
  const job = await getOwnedJob(user.id, jobId);
  if (!job) throw new UserError("That job no longer exists.");
  const [posting] = job.postingId ? await db().select().from(postings).where(eq(postings.id, job.postingId)) : [];
  if (job.description && !onlyExcerpt(job, posting ?? null)) return;
  const url = webLink(job.url ?? posting?.url ?? "");
  const read = url
    ? readSponsorship(text, { sourceName: `Text you pasted${posting ? ` from ${PLATFORM_LABELS[posting.platform]}` : ""}`, url, postedOn: job.postedOn, checkedOn: todayIn(user.profile.timeZone), countries: posting?.countries ?? [] })
    : null;
  await db()
    .update(jobs)
    .set({ description: text, source: "text", fetchedAt: new Date(), ...(read && { sponsorship: mergeSponsorship(job.sponsorship, read) }) })
    .where(and(eq(jobs.id, jobId), eq(jobs.userId, user.id)));
  await assessWithRules(user, jobId);
}
