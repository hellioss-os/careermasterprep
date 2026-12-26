"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAction } from "@/lib/action";
import { createSession, finishSession, requestAIFeedback, submitAnswer } from "./sessions";
import { answerSchema, sessionIdSchema, startSchema } from "./schemas";

export const startInterviewSession = userAction(startSchema, async function startInterviewSession(input, user) {
  const id = await createSession(user.id, input);
  revalidatePath("/interview");
  return id;
});

export const sendAnswer = userAction(answerSchema, async function sendAnswer(input, user) {
  return submitAnswer(user.id, input);
});

export const finishInterview = userAction(z.object({ sessionId: sessionIdSchema }), async function finishInterview({ sessionId }, user) {
  await finishSession(user.id, sessionId);
  revalidatePath(`/interview/${sessionId}`);
  revalidatePath("/interview");
  return null;
});

export const getAIFeedback = userAction(z.object({ sessionId: sessionIdSchema }), async function getAIFeedback({ sessionId }, user) {
  const result = await requestAIFeedback(user.id, sessionId);
  if (result.replaced) revalidatePath(`/interview/${sessionId}`);
  return result;
});
