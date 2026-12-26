import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { CvContent } from "@/lib/domain/cv";
import type { FitDimension, FitGate, JobRequirements } from "@/lib/domain/fit";
import type { InterviewState, RubricScore } from "@/lib/domain/interview";
import type { Language, WorkAuthorization } from "@/lib/domain/profile";

/*
 * Ownership: every table carries user_id, which references profiles.user_id. profiles.user_id is the
 * id of the Neon Auth user. Deleting a profile deletes everything the person owns.
 */

const id = () => uuid("id").primaryKey().defaultRandom();
const owner = () =>
  uuid("user_id")
    .notNull()
    .references(() => profiles.userId, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const factKind = pgEnum("fact_kind", [
  "experience",
  "education",
  "project",
  "leadership",
  "skill",
  "award",
  "certification",
]);
export const factStatus = pgEnum("fact_status", ["suggested", "confirmed", "rejected"]);
export const jobSource = pgEnum("job_source", ["url", "text", "manual"]);
export const jobStatus = pgEnum("job_status", ["saved", "applied", "dismissed"]);
export const engine = pgEnum("engine", ["rules", "ai", "demo"]);
export const applicationStage = pgEnum("application_stage", [
  "preparing",
  "submitted",
  "assessment",
  "interview",
  "offer",
  "accepted",
  "rejected",
  "withdrawn",
]);
export const eventType = pgEnum("event_type", ["created", "stage_changed", "stage_corrected", "note", "cv_linked", "message"]);
export const messageChannel = pgEnum("message_channel", ["email", "linkedin", "phone", "other"]);
export const suggestionStatus = pgEnum("suggestion_status", ["none", "pending", "accepted", "dismissed"]);
export const documentKind = pgEnum("document_kind", ["cv", "cover_letter", "other"]);
export const interviewKind = pgEnum("interview_kind", ["behavioral", "case"]);
export const sessionStatus = pgEnum("session_status", ["active", "completed"]);
export const turnRole = pgEnum("turn_role", ["interviewer", "candidate"]);

export const profiles = pgTable("profiles", {
  userId: uuid("user_id").primaryKey(),
  fullName: text("full_name").notNull().default(""),
  headline: text("headline").notNull().default(""),
  targetRoles: text("target_roles").array().notNull().default(sql`'{}'::text[]`),
  targetLocations: text("target_locations").array().notNull().default(sql`'{}'::text[]`),
  targetIndustries: text("target_industries").array().notNull().default(sql`'{}'::text[]`),
  /** YYYY-MM, or null when not declared. */
  graduationMonth: text("graduation_month"),
  languages: jsonb("languages").$type<Language[]>().notNull().default([]),
  workAuthorizations: jsonb("work_authorizations").$type<WorkAuthorization[]>().notNull().default([]),
  salaryPreference: text("salary_preference").notNull().default(""),
  timeZone: text("time_zone").notNull().default("Asia/Jakarta"),
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const documents = pgTable(
  "documents",
  {
    id: id(),
    userId: owner(),
    kind: documentKind("kind").notNull().default("cv"),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    /** Object key in the private bucket. Never sent to the browser. */
    storageKey: text("storage_key").notNull().unique(),
    extractedText: text("extracted_text"),
    pageCount: integer("page_count"),
    extractionError: text("extraction_error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.createdAt), uniqueIndex("documents_user_sha_idx").on(t.userId, t.sha256)],
);

export const careerFacts = pgTable(
  "career_facts",
  {
    id: id(),
    userId: owner(),
    kind: factKind("kind").notNull(),
    status: factStatus("status").notNull().default("confirmed"),
    /** Role, degree, project or skill name. */
    title: text("title").notNull(),
    organization: text("organization").notNull().default(""),
    /** Free text exactly as the person gives it, e.g. "Jun 2025" or "Expected Aug 2027". */
    startDate: text("start_date").notNull().default(""),
    endDate: text("end_date").notNull().default(""),
    /** What happened, in the person's own words. Numbers a CV may cite must appear here. */
    detail: text("detail").notNull().default(""),
    sourceDocumentId: uuid("source_document_id").references(() => documents.id, { onDelete: "set null" }),
    /** The passage of the source document this came from. */
    sourceQuote: text("source_quote").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.status), index().on(t.sourceDocumentId)],
);

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    userId: owner(),
    source: jobSource("source").notNull(),
    status: jobStatus("status").notNull().default("saved"),
    /** Null means the posting did not say. The app shows "Not stated" and never fills it in. */
    title: text("title"),
    company: text("company"),
    location: text("location"),
    employmentType: text("employment_type"),
    salary: text("salary"),
    postedOn: date("posted_on"),
    deadline: date("deadline"),
    url: text("url"),
    canonicalUrl: text("canonical_url"),
    description: text("description").notNull().default(""),
    requirements: jsonb("requirements").$type<JobRequirements>(),
    /** Normalised URL, or company|title|location. Unique per person. */
    dedupeKey: text("dedupe_key").notNull(),
    isSample: boolean("is_sample").notNull().default(false),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("jobs_user_dedupe_idx").on(t.userId, t.dedupeKey), index().on(t.userId, t.status, t.createdAt)],
);

export const jobFits = pgTable(
  "job_fits",
  {
    id: id(),
    userId: owner(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    engine: engine("engine").notNull(),
    model: text("model"),
    /** Null when there is not enough evidence to score. */
    score: integer("score"),
    /** Sum of the weights that had evidence, 0 to 100. */
    coverage: integer("coverage").notNull(),
    dimensions: jsonb("dimensions").$type<FitDimension[]>().notNull(),
    gates: jsonb("gates").$type<FitGate[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.jobId, t.createdAt), index().on(t.userId)],
);

export const cvVersions = pgTable(
  "cv_versions",
  {
    id: id(),
    userId: owner(),
    name: text("name").notNull(),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    parentId: uuid("parent_id"),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    content: jsonb("content").$type<CvContent>(),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.updatedAt), index().on(t.documentId), index().on(t.jobId)],
);

export const applications = pgTable(
  "applications",
  {
    id: id(),
    userId: owner(),
    jobId: uuid("job_id").references(() => jobs.id, { onDelete: "set null" }),
    cvVersionId: uuid("cv_version_id").references(() => cvVersions.id, { onDelete: "set null" }),
    company: text("company").notNull(),
    roleTitle: text("role_title").notNull(),
    location: text("location").notNull().default(""),
    stage: applicationStage("stage").notNull().default("preparing"),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
    deadline: date("deadline"),
    nextAction: text("next_action").notNull().default(""),
    nextActionDue: date("next_action_due"),
    submittedOn: date("submitted_on"),
    notes: text("notes").notNull().default(""),
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index().on(t.userId, t.stage),
    index().on(t.userId, t.deadline),
    index().on(t.jobId),
    index().on(t.cvVersionId),
  ],
);

/** Append-only. A mistake is fixed by adding a stage_corrected event, not by editing history. */
export const applicationEvents = pgTable(
  "application_events",
  {
    id: id(),
    userId: owner(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    type: eventType("type").notNull(),
    fromStage: applicationStage("from_stage"),
    toStage: applicationStage("to_stage"),
    note: text("note").notNull().default(""),
    messageId: uuid("message_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.applicationId, t.occurredAt), index().on(t.userId, t.occurredAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    userId: owner(),
    applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
    channel: messageChannel("channel").notNull().default("email"),
    sender: text("sender").notNull().default(""),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull(),
    receivedOn: date("received_on"),
    suggestedStage: applicationStage("suggested_stage"),
    /** The exact words in the message that led to the suggestion. */
    suggestionQuote: text("suggestion_quote").notNull().default(""),
    suggestionConfidence: text("suggestion_confidence").$type<"high" | "low">(),
    suggestionStatus: suggestionStatus("suggestion_status").notNull().default("none"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.applicationId)],
);

export const interviewSessions = pgTable(
  "interview_sessions",
  {
    id: id(),
    userId: owner(),
    applicationId: uuid("application_id").references(() => applications.id, { onDelete: "set null" }),
    kind: interviewKind("kind").notNull(),
    /** Slug of the script in src/content/interview. */
    scriptId: text("script_id").notNull(),
    engine: engine("engine").notNull().default("rules"),
    status: sessionStatus("status").notNull().default("active"),
    /** Server-side state. Never send undisclosed case data to the browser. */
    state: jsonb("state").$type<InterviewState>().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId, t.createdAt), index().on(t.applicationId)],
);

export const interviewTurns = pgTable(
  "interview_turns",
  {
    sessionId: uuid("session_id")
      .notNull()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    /** 0, 1, 2… The primary key stops a double submit from adding the same turn twice. */
    position: integer("position").notNull(),
    userId: owner(),
    role: turnRole("role").notNull(),
    content: text("content").notNull(),
    exhibitId: text("exhibit_id"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.position] }), index().on(t.userId)],
);

export const interviewFeedback = pgTable(
  "interview_feedback",
  {
    sessionId: uuid("session_id")
      .primaryKey()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    userId: owner(),
    engine: engine("engine").notNull(),
    model: text("model"),
    overall: real("overall").notNull(),
    summary: text("summary").notNull(),
    scores: jsonb("scores").$type<RubricScore[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

export const assessmentAttempts = pgTable(
  "assessment_attempts",
  {
    id: id(),
    userId: owner(),
    /** Slug of the set in src/content/assessments. */
    setId: text("set_id").notNull(),
    status: sessionStatus("status").notNull().default("active"),
    /** Question id to chosen option id. */
    answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}),
    correct: integer("correct"),
    total: integer("total").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index().on(t.userId, t.startedAt)],
);

/** One row per AI call. Holds no prompt or answer text. */
export const aiRuns = pgTable(
  "ai_runs",
  {
    id: id(),
    userId: owner(),
    feature: text("feature").notNull(),
    model: text("model").notNull(),
    outcome: text("outcome").$type<"ok" | "timeout" | "quota" | "invalid_output" | "error">().notNull(),
    latencyMs: integer("latency_ms").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

export type Profile = typeof profiles.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type CareerFact = typeof careerFacts.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type JobFit = typeof jobFits.$inferSelect;
export type CvVersion = typeof cvVersions.$inferSelect;
export type Application = typeof applications.$inferSelect;
export type ApplicationEvent = typeof applicationEvents.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type InterviewSession = typeof interviewSessions.$inferSelect;
export type InterviewTurn = typeof interviewTurns.$inferSelect;
export type InterviewFeedback = typeof interviewFeedback.$inferSelect;
export type AssessmentAttempt = typeof assessmentAttempts.$inferSelect;
