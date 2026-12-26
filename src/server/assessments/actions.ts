"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import { finishAttempt, saveAttemptAnswer, startAttempt } from "./attempts";
import { answerSchema, finishSchema, startSchema } from "./schemas";

export const startAssessment = userAction(startSchema, async function startAssessment({ setId }, user) {
  const id = await startAttempt(user.id, setId);
  revalidatePath("/assessments");
  return id;
});

export const saveAnswer = userAction(answerSchema, async function saveAnswer(input, user) {
  await saveAttemptAnswer(user.id, input);
  return null;
});

export const finishAssessment = userAction(finishSchema, async function finishAssessment({ attemptId }, user) {
  await finishAttempt(user.id, attemptId);
  revalidatePath("/assessments");
  revalidatePath(`/assessments/${attemptId}`);
  return null;
});
