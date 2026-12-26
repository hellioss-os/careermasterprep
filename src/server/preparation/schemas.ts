import { z } from "zod";
import { CV_TEMPLATES, MAX_BATCH } from "@/lib/domain/preparation";
import { dayField } from "@/server/applications/schemas";
import { MAX_LETTER } from "@/lib/preparation/letter";

const ids = z
  .array(z.uuid())
  .max(200)
  .transform((all) => [...new Set(all.map((id) => id.toLowerCase()))]);

export const selectionSchema = z
  .object({ postingIds: ids, jobIds: ids, template: z.enum(CV_TEMPLATES), withCoverLetter: z.boolean() })
  .refine((v) => v.postingIds.length + v.jobIds.length > 0, "Choose at least one job.")
  .refine((v) => v.postingIds.length + v.jobIds.length <= MAX_BATCH, `Choose at most ${MAX_BATCH} jobs at a time.`);
export type Selection = z.output<typeof selectionSchema>;

export const batchIdSchema = z.object({ batchId: z.uuid() });
export const preparationIdSchema = z.object({ id: z.uuid() });
export const approveAllSchema = z.object({ batchId: z.uuid(), ids: z.array(z.uuid()).min(1, "Nothing is ready to approve.").max(MAX_BATCH) });
export const letterSchema = z.object({
  id: z.uuid(),
  text: z.string().trim().max(MAX_LETTER, "Keep the letter under 6,000 characters."),
  /** What the page showed before the change, so an old page cannot write over a newer letter. */
  before: z.string().max(MAX_LETTER * 2),
});
export const sentSchema = z.object({ id: z.uuid(), submittedByMe: z.literal(true, "Confirm that you submitted it yourself. MasterPrep does not submit applications."), submittedOn: dayField });
