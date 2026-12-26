import { z } from "zod";
import { STAGES } from "@/lib/domain/stages";

/** A day from a date input. Empty means not set. The range catches a half-typed year. */
export const dayField = z
  .string()
  .trim()
  .refine((day) => day === "" || (z.iso.date().safeParse(day).success && day >= "2000-01-01" && day <= "2100-12-31"), "Enter a full date, for example 4 Jan 2027.")
  .transform((day) => day || null);

const details = {
  company: z.string().trim().min(1, "Enter the company.").max(200, "Use 200 characters or fewer."),
  roleTitle: z.string().trim().min(1, "Enter the role.").max(200, "Use 200 characters or fewer."),
  location: z.string().trim().max(200, "Use 200 characters or fewer."),
  deadline: dayField,
  nextAction: z.string().trim().max(300, "Use 300 characters or fewer."),
  nextActionDue: dayField,
  submittedOn: dayField,
  notes: z.string().trim().max(10_000, "Use 10,000 characters or fewer."),
};

type Dates = { nextAction: string; nextActionDue: string | null };
const dateNeedsAction = (v: Dates) => !v.nextActionDue || v.nextAction !== "";
const needsAction = { path: ["nextAction"], message: "Say what is due on that date." };

export const newApplicationSchema = z.object({ ...details, stage: z.enum(STAGES) }).refine(dateNeedsAction, needsAction);
/** `submittedOn` is left out when the form did not show it, so it stays as it is. */
export const editApplicationSchema = z
  .object({ ...details, submittedOn: dayField.optional(), id: z.uuid(), updatedAt: z.iso.datetime() })
  .refine(dateNeedsAction, needsAction);
export const nextActionSchema = z
  .object({ id: z.uuid(), nextAction: details.nextAction, nextActionDue: dayField })
  .refine(dateNeedsAction, needsAction);
export const applicationIdSchema = z.object({ id: z.uuid() });
/** The action as the page showed it, so a stale page cannot tick off a newer one. */
export const doneSchema = z.object({ id: z.uuid(), nextAction: z.string().max(300) });
export const moveStageSchema = z.object({
  id: z.uuid(),
  from: z.enum(STAGES),
  to: z.enum(STAGES),
  /** The person ticked that they sent the application themselves. */
  submittedByMe: z.boolean().default(false),
  /** Empty when they do not remember. */
  submittedOn: dayField.optional(),
});
export const correctStageSchema = z.object({
  id: z.uuid(),
  from: z.enum(STAGES),
  to: z.enum(STAGES),
  note: z.string().trim().min(1, "Say what was wrong, so the history makes sense later.").max(500, "Use 500 characters or fewer."),
});
export const linkCvSchema = z.object({ id: z.uuid(), cvVersionId: z.uuid().nullable() });
