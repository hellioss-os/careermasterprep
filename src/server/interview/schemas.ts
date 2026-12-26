import "server-only";
import { z } from "zod";

export const sessionIdSchema = z.uuid("That interview no longer exists.");
export const startSchema = z.object({ scriptId: z.string().max(80), applicationId: z.uuid().nullish() });
export const answerSchema = z.object({
  sessionId: sessionIdSchema,
  after: z.number().int().min(0).max(1000),
  content: z.string().trim().min(1, "Write an answer first.").max(4000, "Keep your answer under 4,000 characters."),
});
