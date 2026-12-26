import "server-only";
import { z } from "zod";

export const attemptIdSchema = z.uuid("That attempt no longer exists.");
export const startSchema = z.object({ setId: z.string().max(80) });
export const answerSchema = z.object({ attemptId: attemptIdSchema, questionId: z.string().max(80), optionId: z.string().max(20) });
export const finishSchema = z.object({ attemptId: attemptIdSchema });
