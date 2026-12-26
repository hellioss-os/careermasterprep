import { z } from "zod";
import { cvContentSchema } from "@/lib/domain/cv";
import { contentIds } from "./content";

const name = z.string().trim().min(1, "Give this version a name.").max(120, "Use at most 120 characters.");
const jobId = z.uuid().nullable();

/** Issues and AI edits point at lines by id, so two lines with one id would hide a problem. */
const content = cvContentSchema.refine((c) => new Set(contentIds(c)).size === contentIds(c).length, "Two lines share an id. Reload the page.");

export const START_FROM = ["facts", "blank", "copy", "file"] as const;
export const createVersionSchema = z
  .object({ name, start: z.enum(START_FROM), sourceId: z.uuid().nullable(), jobId })
  .refine((v) => (v.start !== "copy" && v.start !== "file") || v.sourceId, { path: ["sourceId"], message: "Choose which one to use." });
export const saveVersionSchema = z.object({ id: z.uuid(), name, jobId, content: content.nullable(), updatedAt: z.iso.datetime() });
export const idSchema = z.object({ id: z.uuid() });
export const editDocumentSchema = z.object({
  id: z.uuid(),
  edits: z.array(z.object({ index: z.number().int().min(0), text: z.string().max(5000) })).min(1, "Change some text first.").max(300),
});
export const suggestEditsSchema = z.object({ versionId: z.uuid(), content });

export type CreateVersionInput = z.input<typeof createVersionSchema>;
export type SaveVersionInput = z.input<typeof saveVersionSchema>;
