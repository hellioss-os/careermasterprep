import "server-only";
import { eq, getTableColumns } from "drizzle-orm";
import {
  applicationEvents,
  applications,
  assessmentAttempts,
  careerFacts,
  cvVersions,
  db,
  documents,
  interviewFeedback,
  interviewSessions,
  interviewTurns,
  jobFits,
  jobs,
  messages,
  profiles,
} from "@/db";

/** Everything the person gave us or that was worked out from it. Files are downloaded one by one from the CV page. */
export async function exportAccount(userId: string) {
  // Left out: where a file is stored, and the state of a case, which would give away its solution.
  const { storageKey: _key, ...documentColumns } = getTableColumns(documents);
  const { state: _state, ...sessionColumns } = getTableColumns(interviewSessions);
  const d = db();
  const [profile, facts, files, jobRows, fits, cvs, apps, events, msgs, sessions, turns, feedback, attempts] = await Promise.all([
    d.select().from(profiles).where(eq(profiles.userId, userId)),
    d.select().from(careerFacts).where(eq(careerFacts.userId, userId)),
    d.select(documentColumns).from(documents).where(eq(documents.userId, userId)),
    d.select().from(jobs).where(eq(jobs.userId, userId)),
    d.select().from(jobFits).where(eq(jobFits.userId, userId)),
    d.select().from(cvVersions).where(eq(cvVersions.userId, userId)),
    d.select().from(applications).where(eq(applications.userId, userId)),
    d.select().from(applicationEvents).where(eq(applicationEvents.userId, userId)),
    d.select().from(messages).where(eq(messages.userId, userId)),
    d.select(sessionColumns).from(interviewSessions).where(eq(interviewSessions.userId, userId)),
    d.select().from(interviewTurns).where(eq(interviewTurns.userId, userId)),
    d.select().from(interviewFeedback).where(eq(interviewFeedback.userId, userId)),
    d.select().from(assessmentAttempts).where(eq(assessmentAttempts.userId, userId)),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    profile: profile[0] ?? null,
    careerFacts: facts,
    documents: files,
    jobs: jobRows,
    jobFits: fits,
    cvVersions: cvs,
    applications: apps,
    applicationEvents: events,
    messages: msgs,
    interviewSessions: sessions,
    interviewTurns: turns,
    interviewFeedback: feedback,
    assessmentAttempts: attempts,
  };
}
