import type { AssessmentSet, OpenQuestion, Question, ReviewedQuestion } from "./types";

const open = (set: AssessmentSet, q: Question): OpenQuestion => ({
  id: q.id,
  prompt: q.prompt,
  seconds: q.seconds,
  ...(q.passage ? { passage: q.passage } : {}),
  ...(q.table ? { table: set.tables[q.table] } : {}),
  options: q.options.map(({ id, text }) => ({ id, text })),
});

export const openQuestions = (set: AssessmentSet): OpenQuestion[] => set.questions.map((q) => open(set, q));

export const reviewQuestions = (set: AssessmentSet, answers: Record<string, string>): ReviewedQuestion[] =>
  set.questions.map((q) => ({ ...open(set, q), answer: q.answer, explanation: q.explanation, chosen: answers[q.id] ?? null }));

export const countCorrect = (set: AssessmentSet, answers: Record<string, string>): number => set.questions.filter((q) => answers[q.id] === q.answer).length;

export const suggestedMinutes = (set: AssessmentSet): number => Math.round(set.questions.reduce((sum, q) => sum + q.seconds, 0) / 60);
