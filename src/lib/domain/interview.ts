import { z } from "zod";

export const interviewStateSchema = z.object({
  /** Index of the current step of the script. */
  step: z.number().int().min(0),
  /** Exhibits the candidate has earned. Nothing else may be shown. */
  disclosedExhibits: z.array(z.string()),
  /** Follow-ups already used on the current step. */
  followUps: z.number().int().min(0),
});
export type InterviewState = z.infer<typeof interviewStateSchema>;

export const rubricScoreSchema = z.object({
  criterion: z.string().max(80),
  /** 1 to 5. */
  score: z.number().min(1).max(5),
  comment: z.string().max(600),
  /** Position of the candidate turn this refers to, and words quoted from it. */
  turn: z.number().int().min(0).nullable(),
  quote: z.string().max(300),
  nextStep: z.string().max(400),
});
export type RubricScore = z.infer<typeof rubricScoreSchema>;
