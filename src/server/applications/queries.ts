import "server-only";
import { listWaiting } from "@/server/preparation/queries";
import { isSent } from "@/lib/tracker/stages";
import type { OpenBatch } from "@/lib/tracker/next";
import { and, count, desc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { cache } from "react";
import { applicationEvents, applications, cvVersions, db, documents, interviewFeedback, interviewSessions, jobs, messages } from "@/db";

const listColumns = {
  id: applications.id,
  company: applications.company,
  roleTitle: applications.roleTitle,
  location: applications.location,
  stage: applications.stage,
  deadline: applications.deadline,
  nextAction: applications.nextAction,
  nextActionDue: applications.nextActionDue,
  isSample: applications.isSample,
  updatedAt: applications.updatedAt,
};

/** Everything the person tracks, without notes. The list page filters and counts in memory: one round trip. */
export const listApplications = (userId: string) => db().select(listColumns).from(applications).where(eq(applications.userId, userId));

export const getApplication = cache(async (userId: string, id: string) => {
  const [row] = await db()
    .select({ application: applications, job: { id: jobs.id, title: jobs.title, company: jobs.company }, cv: { id: cvVersions.id, name: cvVersions.name } })
    .from(applications)
    .leftJoin(jobs, and(eq(jobs.id, applications.jobId), eq(jobs.userId, userId)))
    .leftJoin(cvVersions, and(eq(cvVersions.id, applications.cvVersionId), eq(cvVersions.userId, userId)))
    .where(and(eq(applications.id, id), eq(applications.userId, userId)));
  return row ?? null;
});

export const listHistory = (userId: string, applicationId: string) =>
  db()
    .select()
    .from(applicationEvents)
    .where(and(eq(applicationEvents.applicationId, applicationId), eq(applicationEvents.userId, userId)))
    .orderBy(desc(applicationEvents.occurredAt), desc(applicationEvents.createdAt));

export const listCvChoices = (userId: string) =>
  db().select({ id: cvVersions.id, name: cvVersions.name }).from(cvVersions).where(eq(cvVersions.userId, userId)).orderBy(desc(cvVersions.updatedAt));

/** Saved, and no application yet. */
const onlySaved = (userId: string) =>
  and(
    eq(jobs.userId, userId),
    eq(jobs.status, "saved"),
    sql`not exists (select 1 from ${applications} where ${applications.jobId} = ${jobs.id} and ${applications.userId} = ${userId})`,
  );
export const countSavedJobs = (userId: string) => db().$count(jobs, onlySaved(userId));

export const listPractice = (userId: string, applicationId: string) =>
  db()
    .select({ id: interviewSessions.id, kind: interviewSessions.kind, status: interviewSessions.status, createdAt: interviewSessions.createdAt })
    .from(interviewSessions)
    .where(and(eq(interviewSessions.userId, userId), eq(interviewSessions.applicationId, applicationId)))
    .orderBy(desc(interviewSessions.createdAt))
    .limit(5);

/** Open preparations as the home page needs them: what waits in each batch, and where to send each prepared application from. */
function summarise(waiting: Awaited<ReturnType<typeof listWaiting>>) {
  const byBatch = new Map<string, { review: string[]; waiting: number }>();
  const sendFrom: Record<string, string> = {};
  for (const p of waiting) {
    if (p.stage && isSent(p.stage)) continue;
    if (p.status === "awaiting_user_submission") {
      if (p.applicationId) sendFrom[p.applicationId] = `/prepare/${p.batchId}#p-${p.id}`;
      continue;
    }
    const batch = byBatch.get(p.batchId) ?? { review: [], waiting: 0 };
    if (p.status === "needs_review") batch.review.push(p.company ?? "");
    else batch.waiting++;
    byBatch.set(p.batchId, batch);
  }
  const batches = [...byBatch].map(([batchId, b]): OpenBatch => ({ batchId, review: b.review.length, waiting: b.waiting, onlyCompany: b.review.length === 1 ? b.review[0] || null : null }));
  return { batches, sendFrom };
}

export async function getDashboard(userId: string) {
  const [apps, suggestions, savedJobs, savedCount, sessions, [totals], waiting] = await Promise.all([
    listApplications(userId),
    db()
      .select({ messageId: messages.id, applicationId: messages.applicationId, stage: messages.suggestedStage })
      .from(messages)
      .where(and(eq(messages.userId, userId), eq(messages.suggestionStatus, "pending"), isNotNull(messages.applicationId), isNotNull(messages.suggestedStage))),
    db()
      .select({ id: jobs.id, title: jobs.title, company: jobs.company, location: jobs.location, deadline: jobs.deadline, isSample: jobs.isSample })
      .from(jobs)
      .where(onlySaved(userId))
      .orderBy(desc(jobs.createdAt))
      .limit(5),
    countSavedJobs(userId),
    db()
      .select({
        id: interviewSessions.id,
        kind: interviewSessions.kind,
        status: interviewSessions.status,
        createdAt: interviewSessions.createdAt,
        completedAt: interviewSessions.completedAt,
        company: applications.company,
        applicationId: applications.id,
        overall: interviewFeedback.overall,
        scores: interviewFeedback.scores,
        engine: interviewFeedback.engine,
        model: interviewFeedback.model,
      })
      .from(interviewSessions)
      .leftJoin(interviewFeedback, and(eq(interviewFeedback.sessionId, interviewSessions.id), eq(interviewFeedback.userId, userId)))
      .leftJoin(applications, and(eq(applications.id, interviewSessions.applicationId), eq(applications.userId, userId)))
      .where(eq(interviewSessions.userId, userId))
      .orderBy(desc(interviewSessions.createdAt))
      .limit(3),
    db()
      .select({
        jobs: db().$count(jobs, and(eq(jobs.userId, userId), ne(jobs.status, "dismissed"))),
        documents: count(),
      })
      .from(documents)
      .where(eq(documents.userId, userId)),
    listWaiting(userId),
  ]);
  return {
    applications: apps,
    // The filters above rule out null. The types cannot know that.
    suggestions: suggestions.map((s) => ({ messageId: s.messageId, applicationId: s.applicationId!, stage: s.stage! })),
    savedJobs,
    savedCount,
    ...summarise(waiting),
    sessions,
    hasJob: (totals?.jobs ?? 0) > 0,
    hasDocument: (totals?.documents ?? 0) > 0,
  };
}
