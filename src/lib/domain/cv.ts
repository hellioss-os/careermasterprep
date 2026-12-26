import { z } from "zod";

/** Every bullet names the confirmed career facts that support it. No facts, no export. */
export const cvBulletSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().trim().max(500),
  factIds: z.array(z.uuid()).max(6),
});
export const cvEntrySchema = z.object({
  id: z.string().min(1).max(40),
  heading: z.string().trim().max(200),
  organization: z.string().trim().max(200),
  dates: z.string().trim().max(80),
  place: z.string().trim().max(120).optional(),
  /** A web address behind the entry's name, for example a slide deck. */
  url: z.string().trim().max(300).optional(),
  factIds: z.array(z.uuid()).max(6),
  bullets: z.array(cvBulletSchema).max(12),
});
/** How a section is printed. Without one, the template chooses by the section's title. */
export const SECTION_LAYOUTS = ["entries", "compact", "list", "line", "labels"] as const;
export type SectionLayout = (typeof SECTION_LAYOUTS)[number];
export const cvSectionSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().trim().min(1).max(80),
  entries: z.array(cvEntrySchema).max(20),
  layout: z.enum(SECTION_LAYOUTS).optional(),
});
export const cvContentSchema = z.object({
  fullName: z.string().trim().max(120),
  contactLine: z.string().trim().max(300),
  summary: z.object({ text: z.string().trim().max(800), factIds: z.array(z.uuid()).max(12) }),
  sections: z.array(cvSectionSchema).max(10),
});
export type CvBullet = z.infer<typeof cvBulletSchema>;
export type CvEntry = z.infer<typeof cvEntrySchema>;
export type CvSection = z.infer<typeof cvSectionSchema>;
export type CvContent = z.infer<typeof cvContentSchema>;

export type TruthIssue = {
  level: "block" | "warn";
  code:
    | "no_source"
    | "unknown_source"
    | "number_not_in_source"
    | "identity_mismatch"
    | "skill_not_in_facts"
    | "unfinished_not_marked"
    | "overclaimed_role"
    | "copied_from_job";
  /** Where the problem is: a bullet, entry or "summary" id. */
  targetId: string;
  message: string;
};
