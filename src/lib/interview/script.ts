import { z } from "zod";
import { interviewStateSchema } from "@/lib/domain/interview";
import type { Target } from "./numbers";

/** What the browser may receive about an exhibit once it is disclosed. */
export type ExhibitData = {
  id: string;
  title: string;
  /** Heading of the first column, then of each number column. */
  columns: string[];
  groups: { label?: string; rows: ExhibitRow[] }[];
  /** Index of the number column to draw as bars. */
  barColumn?: number;
  note?: string;
};
export type ExhibitRow = { label: string; values: number[]; digits?: number; suffix?: string; total?: boolean };

/** Something the rules look for in an answer. */
export type Check = {
  id: string;
  /** Fits after "You covered" and "Not seen:". */
  label: string;
  /** Any one match is enough. */
  any?: RegExp[];
  target?: Target;
  test?: (text: string) => boolean;
  /** Asked when this is missing. Without one, the check only counts for feedback. */
  followUp?: string;
  /** Asked instead when a number was given but it is not the right one. */
  wrong?: string;
  /** The next step to give in feedback when this was missing. */
  advice: string;
};

export type Step = {
  id: string;
  label: string;
  /** What this step is for. Kept for an AI interviewer; the fixed script does not read it. */
  goal: string;
  /** Said on entering the step. */
  prompt: string;
  exhibitId?: string;
  /** An opening step waits for questions and moves on when the candidate is ready. */
  questionsOnly?: boolean;
  checks: Check[];
  /** How many of the checks with a follow-up are enough. All of them by default. */
  enough?: number;
  maxFollowUps: number;
  hints: string[];
  /** Said before the next prompt, when the step was passed or when we move on without it. */
  passed: string;
  movedOn: string;
};

/** Data the interviewer gives only when asked. */
export type Fact = {
  id: string;
  ask: RegExp[];
  answer: string;
  exhibitId?: string;
  /** First and last step index at which this is the answer. */
  from?: number;
  to?: number;
  /** Used only when no other fact fits the question. */
  fallback?: boolean;
};

export type Criterion = {
  name: string;
  description: string;
  /** Checks that count, by step id. "*" is every step that has the check. */
  checks: { step: string; check: string }[];
  /** How many met checks earn the full score. All of them by default. */
  enough?: number;
  /** No score until this step is reached. By default any step with one of the checks will do. */
  needs?: string;
  /** The next step when nothing was missing. */
  stretch: string;
};

export type Script = {
  id: string;
  kind: "case" | "behavioral";
  /** One line for the menu. */
  name: string;
  title: string;
  intro: string;
  minutes: number;
  provenance: string;
  steps: Step[];
  facts: Fact[];
  exhibits: ExhibitData[];
  unknown: string;
  closing: string;
  criteria: Criterion[];
  /** Also score how answers are put across, by length and signposting. */
  scoreCommunication?: boolean;
  limits: string;
  modelAnswer: { heading: string; body: string }[];
};

const logEntrySchema = z.object({
  position: z.number().int(),
  step: z.number().int(),
  kind: z.enum(["answer", "question", "hint", "skip"]),
  /** Said after a follow-up or a hint on the same step. */
  prompted: z.boolean(),
});
export type LogEntry = z.infer<typeof logEntrySchema>;

/** The shared state, plus which step each candidate turn belongs to. */
export const practiceStateSchema = interviewStateSchema.extend({ hints: z.number().int().min(0), log: z.array(logEntrySchema) });
export type PracticeState = z.infer<typeof practiceStateSchema>;

export type CandidateTurn = { position: number; content: string };
