import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { applications, cvVersions, db, jobFits, jobs, postings, preparationBatches, preparationEvents, preparations, profiles } from "@/db";
import { blocks, checkTruth } from "@/lib/cv/truth";
import { todayIn } from "@/lib/dates";
import type { FitGate } from "@/lib/domain/fit";
import type { PreparationStatus } from "@/lib/domain/preparation";
import { currentGates, rowFit } from "@/lib/jobs/list";
import { against, type Reviewed } from "@/lib/preparation/review";
import { ANYWAY, countStatuses, MAX_ATTEMPTS, OPEN_STATUSES } from "@/lib/preparation/status";
import { toFactInput, toTruthJob } from "@/server/cv/queries";
import { leaderOf } from "@/server/discovery/consolidate";
import { listConfirmedFacts } from "@/server/facts/queries";

const chosenAnywayAt = () => sql<Date | null>`(
  select max(e.created_at) from ${preparationEvents} e where e.preparation_id = ${preparations.id} and e.actor = 'person' and e.from_status = 'needs_review' and e.to_status = 'queued' and e.note = ${ANYWAY}
)`.mapWith(preparationEvents.createdAt);

const leader = alias(postings, "leader");

export type PostingState = { closedAt: Date | null; lastSeenAt: Date };
/** Whether the public vacancy a job was saved from is still listed. Null for a job that did not come from one. */
export async function postingOf(postingId: string | null): Promise<PostingState | null> {
  if (!postingId) return null;
  const row = await leaderOf(postingId);
  return row && { closedAt: row.closedAt, lastSeenAt: row.lastSeenAt };
}

/** Rows of one batch, or one row, with everything needed to judge whether it can be approved. The page and the approval read the same. */
export async function loadPreparations(userId: string, which: { batchId: string } | { id: string }) {
  const rows = await db()
    .select({
      id: preparations.id,
      batchId: preparations.batchId,
      status: preparations.status,
      note: preparations.note,
      coverLetter: preparations.coverLetter,
      coverLetterEngine: preparations.coverLetterEngine,
      withCoverLetter: preparationBatches.withCoverLetter,
      anywayAt: chosenAnywayAt(),
      job: {
        id: jobs.id,
        title: jobs.title,
        company: jobs.company,
        location: jobs.location,
        url: jobs.url,
        deadline: jobs.deadline,
        description: jobs.description,
        requirements: jobs.requirements,
        sponsorship: jobs.sponsorship,
        isSample: jobs.isSample,
      },
      adapter: postings.adapter,
      // The record that stands for the vacancy speaks for it, also when the job was saved from another one.
      closedAt: sql<Date | null>`case when ${leader.id} is null then ${postings.closedAt} else ${leader.closedAt} end`.mapWith(postings.closedAt),
      lastSeenAt: sql<Date | null>`coalesce(${leader.lastSeenAt}, ${postings.lastSeenAt})`.mapWith(postings.lastSeenAt),
      application: { id: applications.id, stage: applications.stage, submittedOn: applications.submittedOn },
      cv: { id: cvVersions.id, name: cvVersions.name, content: cvVersions.content, template: cvVersions.template },
      timeZone: profiles.timeZone,
    })
    .from(preparations)
    .innerJoin(preparationBatches, and(eq(preparationBatches.id, preparations.batchId), eq(preparationBatches.userId, userId)))
    .innerJoin(profiles, eq(profiles.userId, preparations.userId))
    .innerJoin(jobs, and(eq(jobs.id, preparations.jobId), eq(jobs.userId, userId)))
    .leftJoin(postings, eq(postings.id, jobs.postingId))
    .leftJoin(leader, eq(leader.id, postings.duplicateOf))
    .leftJoin(applications, and(eq(applications.id, preparations.applicationId), eq(applications.userId, userId)))
    .leftJoin(cvVersions, and(eq(cvVersions.id, preparations.cvVersionId), eq(cvVersions.userId, userId)))
    .where(and(eq(preparations.userId, userId), "id" in which ? eq(preparations.id, which.id) : eq(preparations.batchId, which.batchId)))
    .orderBy(asc(preparations.position));
  if (!rows.length) return [];

  const [fits, confirmed] = await Promise.all([
    db()
      .selectDistinctOn([jobFits.jobId])
      .from(jobFits)
      .where(and(eq(jobFits.userId, userId), inArray(jobFits.jobId, rows.map((r) => r.job.id))))
      .orderBy(jobFits.jobId, desc(jobFits.createdAt)),
    listConfirmedFacts(userId),
  ]);
  const facts = confirmed.map(toFactInput);
  return rows.map(({ timeZone, closedAt, lastSeenAt, ...row }) => {
    const today = todayIn(timeZone);
    const fit = fits.find((f) => f.jobId === row.job.id);
    const gates: FitGate[] = fit ? currentGates(fit, row.job, today) : [];
    const failedGates = gates.filter((g) => g.verdict === "fail");
    const issues = row.cv?.content ? checkTruth({ content: row.cv.content, facts, job: toTruthJob(row.job), today }) : [];
    const cvBlocks = blocks(issues);
    const reviewed: Reviewed = {
      status: row.status,
      stage: row.application?.stage ?? null,
      hasCv: Boolean(row.cv),
      cvBlocks: cvBlocks.length,
      coverLetter: row.coverLetter,
      failedGates: failedGates.length,
      closedAt,
      anywayAt: row.anywayAt,
    };
    const posting: PostingState | null = lastSeenAt && { closedAt, lastSeenAt };
    return {
      ...row,
      fit: fit ? rowFit(fit, row.job.deadline, today, false) : null,
      failedGates,
      flaggedGates: gates.filter((g) => g.verdict === "flag"),
      cvBlocks,
      cvWarnings: issues.length - cvBlocks.length,
      reviewed,
      ruledOut: against(reviewed) !== null,
      posting,
    };
  });
}
export type PreparationView = Awaited<ReturnType<typeof loadPreparations>>[number];

export async function getBatch(userId: string, batchId: string) {
  const [[batch], rows] = await Promise.all([
    db()
      .select()
      .from(preparationBatches)
      .where(and(eq(preparationBatches.id, batchId), eq(preparationBatches.userId, userId))),
    loadPreparations(userId, { batchId }),
  ]);
  return batch ? { batch, rows } : null;
}

export async function listBatches(userId: string) {
  const [batches, rows] = await Promise.all([
    db().select().from(preparationBatches).where(eq(preparationBatches.userId, userId)).orderBy(desc(preparationBatches.createdAt)).limit(100),
    db()
      .select({ batchId: preparations.batchId, status: preparations.status, title: jobs.title, company: jobs.company })
      .from(preparations)
      .innerJoin(jobs, and(eq(jobs.id, preparations.jobId), eq(jobs.userId, userId)))
      .where(eq(preparations.userId, userId))
      .orderBy(asc(preparations.position)),
  ]);
  return batches.map((batch) => {
    const mine = rows.filter((r) => r.batchId === batch.id);
    return { ...batch, counts: countStatuses(mine), jobs: mine.filter((r) => r.status !== "cancelled") };
  });
}

export const listEvents = (userId: string, preparationId: string) =>
  db()
    .select()
    .from(preparationEvents)
    .where(and(eq(preparationEvents.preparationId, preparationId), eq(preparationEvents.userId, userId)))
    .orderBy(asc(preparationEvents.createdAt));

export const NOTHING_MADE = "Nothing was made yet";

/** The history of one row, reduced to what the next attempt needs to know. */
export async function attemptsOf(userId: string, preparationId: string) {
  const events = await listEvents(userId, preparationId);
  const lastQueued = events.findLastIndex((e) => e.toStatus === "queued");
  return {
    tooMany: events.slice(lastQueued + 1).filter((e) => e.toStatus === "preparing").length > MAX_ATTEMPTS,
    anywayAt: events.findLast((e) => e.actor === "person" && e.fromStatus === "needs_review" && e.toStatus === "queued" && e.note === ANYWAY)?.createdAt ?? null,
    /** What was said about the CV the last time this was ready, for an attempt that uses the same CV again. */
    lastNote: events.findLast((e) => e.actor === "app" && e.toStatus === "needs_review" && !e.note.startsWith(NOTHING_MADE))?.note ?? "",
    firstStart: events.find((e) => e.toStatus === "preparing")?.createdAt ?? null,
  };
}

/** The latest preparation of an application, for the link on its page. */
export async function preparationOf(userId: string, applicationId: string): Promise<{ id: string; batchId: string; status: PreparationStatus } | null> {
  const [row] = await db()
    .select({ id: preparations.id, batchId: preparations.batchId, status: preparations.status })
    .from(preparations)
    .where(and(eq(preparations.userId, userId), eq(preparations.applicationId, applicationId), sql`${preparations.status} <> 'cancelled'`))
    .orderBy(desc(preparations.createdAt))
    .limit(1);
  return row ?? null;
}

/** What waits for the person across all batches, for the home page. */
export async function listWaiting(userId: string) {
  return db()
    .select({ id: preparations.id, batchId: preparations.batchId, status: preparations.status, applicationId: preparations.applicationId, stage: applications.stage, company: jobs.company })
    .from(preparations)
    .innerJoin(jobs, and(eq(jobs.id, preparations.jobId), eq(jobs.userId, userId)))
    .leftJoin(applications, and(eq(applications.id, preparations.applicationId), eq(applications.userId, userId)))
    .where(and(eq(preparations.userId, userId), inArray(preparations.status, [...OPEN_STATUSES])))
    .orderBy(asc(preparations.createdAt), asc(preparations.position));
}
