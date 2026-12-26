import { z } from "zod";
import { parseJobUrl } from "./links";
import { MAX_DESCRIPTION } from "./parse";
import { oneLine, tidyParagraphs } from "./text";

const line = z
  .string()
  .max(2000)
  .transform((s) => oneLine(s) || null)
  .pipe(z.string().max(200, "Keep this under 200 characters.").nullable());
const day = z.union([z.literal("").transform(() => null), z.iso.date("Enter a real date."), z.null()]);
const link = z.string().max(2100, "This link is too long.").transform((value, ctx) => {
  if (!value.trim()) return null;
  const url = parseJobUrl(value);
  if (!url) ctx.addIssue({ code: "custom", message: "Enter a full web link, such as https://example.com/jobs/12." });
  return url?.href ?? null;
});
const description = z
  .string()
  .max(400_000, "This text is too long.")
  .transform(tidyParagraphs)
  .pipe(z.string().max(MAX_DESCRIPTION, `Keep the job text under ${MAX_DESCRIPTION.toLocaleString("en-GB")} characters.`));

const fields = { title: line, company: line, location: line, employmentType: line, salary: line, postedOn: day, deadline: day, url: link, description };

export const newJobSchema = z
  .object({
    ...fields,
    source: z.enum(["url", "text", "manual"]),
    /** Save although a job with the same company, title and location is already there. */
    allowSimilar: z.boolean().default(false),
  })
  .refine((job) => job.title || job.company || job.url || job.description, "Add at least a title, a company, a link or the job text.");
export type NewJobInput = z.input<typeof newJobSchema>;
export type NewJob = z.output<typeof newJobSchema>;

export const editJobSchema = z.object({ id: z.uuid(), ...fields });
export type JobEdit = z.output<typeof editJobSchema>;

export const jobIdSchema = z.object({ id: z.uuid() });
export const readLinkSchema = z.object({ url: link.refine((u) => u !== null, "Paste the link to the job.") });
export const readTextSchema = z.object({ url: link, text: description.refine((t) => t.length > 0, "Paste the job text first.") });
export const startApplicationSchema = z.object({ id: z.uuid(), company: line.optional(), title: line.optional() });
export const assessSchema = z.object({ id: z.uuid(), engine: z.enum(["rules", "ai"]) });
