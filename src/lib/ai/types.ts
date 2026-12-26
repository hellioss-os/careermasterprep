import { z } from "zod";
import type { CareerFact } from "@/db/schema";
import { fitDimensionSchema, jobRequirementsSchema } from "@/lib/domain/fit";
import { rubricScoreSchema } from "@/lib/domain/interview";
import type { Language } from "@/lib/domain/profile";

export type FactInput = Pick<CareerFact, "id" | "kind" | "title" | "organization" | "startDate" | "endDate" | "detail">;

export type AnalyzeJobInput = {
  job: { title: string | null; company: string | null; location: string | null; description: string };
  profile: { targetRoles: string[]; targetLocations: string[]; targetIndustries: string[]; languages: Language[] };
  facts: FactInput[];
};
export const jobAnalysisSchema = z.object({
  requirements: jobRequirementsSchema,
  dimensions: z.array(fitDimensionSchema).max(5),
});
export type JobAnalysis = z.infer<typeof jobAnalysisSchema>;

export type SuggestCvEditsInput = {
  bullets: { id: string; text: string; factIds: string[] }[];
  facts: FactInput[];
  jobDescription: string;
};
export const cvEditsSchema = z.object({
  edits: z
    .array(z.object({ bulletId: z.string(), text: z.string().max(500), factIds: z.array(z.string()).min(1).max(6), reason: z.string().max(300) }))
    .max(30),
});
export type CvEdits = z.infer<typeof cvEditsSchema>;

export type TranscriptTurn = { position: number; role: "interviewer" | "candidate"; content: string };
export type InterviewTurnInput = {
  kind: "behavioral" | "case";
  /** What the interviewer is trying to learn in this step. */
  goal: string;
  /** The only facts the interviewer may reveal now. Never pass undisclosed case data. */
  disclosable: string[];
  transcript: TranscriptTurn[];
};
export const interviewReplySchema = z.object({ message: z.string().min(1).max(1200), stepComplete: z.boolean() });
export type InterviewReply = z.infer<typeof interviewReplySchema>;

export type ScoreInterviewInput = { kind: "behavioral" | "case"; criteria: { name: string; description: string }[]; transcript: TranscriptTurn[] };
export const interviewScoreSchema = z.object({
  overall: z.number().min(1).max(5),
  summary: z.string().max(1000),
  scores: z.array(rubricScoreSchema).min(1).max(8),
});
export type InterviewScore = z.infer<typeof interviewScoreSchema>;

export type CoverLetterInput = { job: AnalyzeJobInput["job"]; facts: FactInput[]; fullName: string };
export const coverLetterSchema = z.object({
  paragraphs: z.array(z.object({ text: z.string().min(1).max(1200), factIds: z.array(z.string()).max(8) })).min(2).max(5),
});
export type CoverLetter = z.infer<typeof coverLetterSchema>;

/** Every method validates its output and throws AIError on failure. Callers go through runAI. */
export interface AIProvider {
  readonly model: string;
  analyzeJob(input: AnalyzeJobInput): Promise<JobAnalysis>;
  suggestCvEdits(input: SuggestCvEditsInput): Promise<CvEdits>;
  /** Every paragraph names the facts behind it. The caller still runs the truth check on the text. */
  draftCoverLetter(input: CoverLetterInput): Promise<CoverLetter>;
  generateInterviewTurn(input: InterviewTurnInput): Promise<InterviewReply>;
  scoreInterview(input: ScoreInterviewInput): Promise<InterviewScore>;
}

export type AIFailure = "timeout" | "quota" | "invalid_output" | "error";
export class AIError extends Error {
  constructor(
    readonly kind: AIFailure,
    message: string,
  ) {
    super(message);
  }
}
