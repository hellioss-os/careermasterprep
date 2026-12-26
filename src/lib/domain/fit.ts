import { z } from "zod";

/** What the posting asks for, each with the exact words it came from. */
export const requirementSchema = z.object({
  text: z.string().max(400),
  /** Verbatim passage of the job description. */
  quote: z.string().max(600),
});
export const jobRequirementsSchema = z.object({
  skills: z.array(requirementSchema).max(40),
  languages: z.array(requirementSchema.extend({ language: z.string().max(60) })).max(10),
  degree: requirementSchema.nullable(),
  graduation: requirementSchema.nullable(),
  minYears: requirementSchema.extend({ years: z.number().min(0).max(40) }).nullable(),
  workAuthorization: requirementSchema.nullable(),
  sponsorship: requirementSchema.nullable(),
});
export type JobRequirements = z.infer<typeof jobRequirementsSchema>;

export const FIT_DIMENSIONS = {
  analytical: { label: "Analytical and core skills", weight: 30 },
  experience: { label: "Relevant experience", weight: 20 },
  leadership: { label: "Leadership and communication", weight: 20 },
  career: { label: "Career alignment", weight: 20 },
  logistics: { label: "Location and preferences", weight: 10 },
} as const;
export type FitDimensionKey = keyof typeof FIT_DIMENSIONS;

export const fitEvidenceSchema = z.object({
  /** A confirmed career fact, or null when the evidence is a profile preference. */
  factId: z.uuid().nullable(),
  factText: z.string().max(400),
  jobQuote: z.string().max(600),
});
export const fitDimensionSchema = z.object({
  key: z.enum(["analytical", "experience", "leadership", "career", "logistics"]),
  /** Null when there is no evidence either way. Never a guess. */
  score: z.number().int().min(0).max(100).nullable(),
  evidence: z.array(fitEvidenceSchema).max(12),
  gaps: z.array(z.string().max(300)).max(12),
});
export type FitDimension = z.infer<typeof fitDimensionSchema>;

export const GATE_VERDICTS = ["pass", "fail", "flag", "unverified"] as const;
export const fitGateSchema = z.object({
  key: z.enum(["work_authorization", "sponsorship", "language", "graduation", "degree", "experience", "deadline"]),
  verdict: z.enum(GATE_VERDICTS),
  reason: z.string().max(400),
  /** Exact job wording, or empty when the posting is silent. */
  jobQuote: z.string().max(600),
});
export type FitGate = z.infer<typeof fitGateSchema>;

export const MIN_COVERAGE = 60;

export function fitBand(score: number | null, coverage: number) {
  if (score === null || coverage < MIN_COVERAGE) return "Not enough information";
  if (score >= 75) return "Strong";
  if (score >= 60) return "Good";
  if (score >= 45) return "Moderate";
  if (score >= 30) return "Weak";
  return "Poor";
}

/** Weighted mean of the dimensions that have evidence, with the weights rescaled. */
export function overallFit(dimensions: Pick<FitDimension, "key" | "score">[]) {
  let weight = 0;
  let total = 0;
  for (const d of dimensions) {
    if (d.score === null) continue;
    weight += FIT_DIMENSIONS[d.key].weight;
    total += FIT_DIMENSIONS[d.key].weight * d.score;
  }
  return { coverage: weight, score: weight ? Math.round(total / weight) : null };
}
