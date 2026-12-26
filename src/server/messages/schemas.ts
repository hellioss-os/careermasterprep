import { z } from "zod";
import { STAGES } from "@/lib/domain/stages";
import { dayField } from "@/server/applications/schemas";

export const newMessageSchema = z.object({
  applicationId: z.uuid(),
  channel: z.enum(["email", "linkedin", "phone", "other"]),
  sender: z.string().trim().max(200, "Use 200 characters or fewer."),
  subject: z.string().trim().max(300, "Use 300 characters or fewer."),
  body: z.string().trim().min(1, "Paste the message.").max(20_000, "Use 20,000 characters or fewer."),
  receivedOn: dayField,
});
export const messageIdSchema = z.object({ id: z.uuid() });
export const approveSuggestionSchema = z.object({
  id: z.uuid(),
  /** The stage the page showed when the person clicked. */
  from: z.enum(STAGES),
  submittedByMe: z.boolean().default(false),
  submittedOn: dayField.optional(),
});
