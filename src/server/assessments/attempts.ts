import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getSet } from "@/content/assessments";
import { assessmentAttempts, db, type AssessmentAttempt } from "@/db";
import { countCorrect, openQuestions, reviewQuestions } from "@/lib/assessments/score";
import type { OpenQuestion, ReviewedQuestion } from "@/lib/assessments/types";
import { UserError } from "@/lib/errors";

const GONE = "That attempt no longer exists.";

async function owned(userId: string, id: string): Promise<AssessmentAttempt | null> {
  const [row] = await db()
    .select()
    .from(assessmentAttempts)
    .where(and(eq(assessmentAttempts.id, id), eq(assessmentAttempts.userId, userId)));
  return row ?? null;
}

const isOpen = (userId: string, id: string) =>
  and(eq(assessmentAttempts.id, id), eq(assessmentAttempts.userId, userId), eq(assessmentAttempts.status, "active"));

export async function startAttempt(userId: string, setId: string): Promise<string> {
  const set = getSet(setId);
  if (!set) throw new UserError("That practice set no longer exists.");
  const id = crypto.randomUUID();
  await db().insert(assessmentAttempts).values({ id, userId, setId, total: set.questions.length });
  return id;
}

export type AttemptView = { id: string; setId: string; name: string } & (
  | { status: "active"; questions: OpenQuestion[]; answers: Record<string, string> }
  | { status: "completed"; questions: ReviewedQuestion[]; correct: number; total: number }
);

/** Answers and explanations are only in the view of a completed attempt. */
export async function getAttemptView(userId: string, id: string): Promise<AttemptView | null> {
  const attempt = await owned(userId, id);
  const set = attempt && getSet(attempt.setId);
  if (!attempt || !set) return null;
  const base = { id: attempt.id, setId: set.id, name: set.name };
  return attempt.status === "active"
    ? { ...base, status: "active", questions: openQuestions(set), answers: attempt.answers }
    : { ...base, status: "completed", questions: reviewQuestions(set, attempt.answers), correct: attempt.correct ?? 0, total: attempt.total };
}

export async function saveAttemptAnswer(userId: string, input: { attemptId: string; questionId: string; optionId: string }): Promise<void> {
  const attempt = await owned(userId, input.attemptId);
  const question = attempt && getSet(attempt.setId)?.questions.find((q) => q.id === input.questionId);
  if (!attempt) throw new UserError(GONE);
  if (!question?.options.some((o) => o.id === input.optionId)) throw new UserError("That answer is not one of the options.");
  // Merged in the database, so answers from two tabs do not overwrite each other.
  const saved = await db()
    .update(assessmentAttempts)
    .set({ answers: sql`${assessmentAttempts.answers} || ${JSON.stringify({ [input.questionId]: input.optionId })}::jsonb` })
    .where(isOpen(userId, input.attemptId))
    .returning({ id: assessmentAttempts.id });
  if (saved.length === 0) throw new UserError("This attempt is finished, so its answers can no longer be changed.");
}

/** Scores and locks the attempt. Doing it twice is harmless. */
export async function finishAttempt(userId: string, id: string): Promise<void> {
  for (let tries = 0; tries < 3; tries++) {
    const attempt = await owned(userId, id);
    const set = attempt && getSet(attempt.setId);
    if (!attempt || !set) throw new UserError(GONE);
    if (attempt.status !== "active") return;
    const closed = await db()
      .update(assessmentAttempts)
      .set({ status: "completed", completedAt: new Date(), correct: countCorrect(set, attempt.answers) })
      // An answer saved since we read the row would be left out of the score, so read again.
      .where(and(isOpen(userId, id), sql`${assessmentAttempts.answers} = ${JSON.stringify(attempt.answers)}::jsonb`))
      .returning({ id: assessmentAttempts.id });
    if (closed.length) return;
  }
  throw new UserError("Your answers have just changed. Try again.");
}

export type AttemptSummary = { id: string; setId: string; active: boolean; startedAt: Date; answered: number; correct: number | null; total: number };

export async function listAttempts(userId: string): Promise<AttemptSummary[]> {
  const rows = await db().select().from(assessmentAttempts).where(eq(assessmentAttempts.userId, userId)).orderBy(desc(assessmentAttempts.startedAt)).limit(50);
  return rows
    .filter((r) => getSet(r.setId))
    .map((r) => ({ id: r.id, setId: r.setId, active: r.status === "active", startedAt: r.startedAt, answered: Object.keys(r.answers).length, correct: r.correct, total: r.total }));
}
