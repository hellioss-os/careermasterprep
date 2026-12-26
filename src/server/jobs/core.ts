import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { applications, db, jobFits, jobs, type Job, type Profile } from "@/db";
import { runAI } from "@/lib/ai";
import type { FactInput } from "@/lib/ai/types";
import { todayIn } from "@/lib/dates";
import { overallFit, type FitDimension } from "@/lib/domain/fit";
import { UserError } from "@/lib/errors";
import { assess, completeDimensions, factText } from "@/lib/jobs/fit";
import type { Applicant } from "@/lib/jobs/gates";
import { canonicalUrl, dedupeKey, parseJobUrl, roleKey } from "@/lib/jobs/links";
import type { JobEdit, NewJob } from "@/lib/jobs/schema";
import { createApplication } from "@/server/applications/core";
import { listConfirmedFacts } from "@/server/facts/queries";
import { getOwnedJob } from "./queries";

/** The person whose job it is. Every function here works only on their own rows. */
export type Person = { id: string; profile: Profile };

const GONE = "That job no longer exists.";
const MAX_AI_TEXT = 20_000;

async function ownedJob(userId: string, id: string): Promise<Job> {
  const job = await getOwnedJob(userId, id);
  if (!job) throw new UserError(GONE);
  return job;
}

const canonical = (url: string | null) => {
  const parsed = url && parseJobUrl(url);
  return parsed ? canonicalUrl(parsed) : null;
};

async function findByKey(userId: string, key: string) {
  const [row] = await db()
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.userId, userId), eq(jobs.dedupeKey, key)));
  return row?.id ?? null;
}

/** The job already saved from this link, if any. Asked before fetching, so a known page is not fetched twice. */
export const findJobByUrl = (userId: string, url: string) => findByKey(userId, dedupeKey({ url, title: null, company: null, location: null, description: "" }));

/** Same company, title and location under another link: the same role is often posted in two places. */
async function findSimilar(userId: string, job: Pick<NewJob, "title" | "company" | "location">) {
  const key = roleKey(job);
  if (!key || !job.location) return null;
  const rows = await db().select({ id: jobs.id, title: jobs.title, company: jobs.company, location: jobs.location }).from(jobs).where(eq(jobs.userId, userId));
  return rows.find((r) => roleKey(r) === key)?.id ?? null;
}

export type SaveResult = { status: "created" | "duplicate" | "similar"; id: string };

export async function createJob(person: Person, { allowSimilar, ...input }: NewJob): Promise<SaveResult> {
  const key = dedupeKey(input);
  const same = await findByKey(person.id, key);
  if (same) return { status: "duplicate", id: same };
  if (!allowSimilar) {
    const similar = await findSimilar(person.id, input);
    if (similar) return { status: "similar", id: similar };
  }
  const [row] = await db()
    .insert(jobs)
    .values({ ...input, userId: person.id, canonicalUrl: canonical(input.url), dedupeKey: key, fetchedAt: input.source === "url" ? new Date() : null })
    .onConflictDoNothing()
    .returning({ id: jobs.id });
  if (!row) {
    // Saved twice at the same moment.
    const id = await findByKey(person.id, key);
    if (!id) throw new Error("Insert was skipped without a duplicate");
    return { status: "duplicate", id };
  }
  await assessWithRules(person, row.id);
  return { status: "created", id: row.id };
}

export async function updateJob(person: Person, { id, ...input }: JobEdit) {
  const job = await ownedJob(person.id, id);
  // Text that came from a posting stays as it was saved, because it is the record of what the employer asked for.
  const description = job.source === "manual" || !job.description ? input.description : job.description;
  const next = { ...input, description };
  const key = dedupeKey(next);
  const taken = await findByKey(person.id, key);
  if (taken && taken !== id) throw new UserError("You already have another job with this link or with the same company, title and location.");
  await db().batch([
    db()
      .update(jobs)
      .set({ ...next, canonicalUrl: canonical(input.url), dedupeKey: key })
      .where(and(eq(jobs.id, id), eq(jobs.userId, person.id))),
    // An application copied its deadline from here. It follows, unless the person has since given it another one.
    db()
      .update(applications)
      .set({ deadline: next.deadline })
      .where(and(eq(applications.jobId, id), eq(applications.userId, person.id), sql`${applications.deadline} is not distinct from ${job.deadline}::date`)),
  ]);
  await assessWithRules(person, id);
}

export async function dismissJob(userId: string, id: string) {
  await ownedJob(userId, id);
  await db()
    .update(jobs)
    .set({ status: "dismissed" })
    .where(and(eq(jobs.id, id), eq(jobs.userId, userId)));
}

async function findApplication(userId: string, jobId: string) {
  const [row] = await db()
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.jobId, jobId), eq(applications.userId, userId)))
    .orderBy(desc(applications.createdAt))
    .limit(1);
  return row?.id ?? null;
}

/** Undoes a dismissal. A job with an application goes back to "applied". */
export async function restoreJob(userId: string, id: string) {
  await ownedJob(userId, id);
  const status = (await findApplication(userId, id)) ? "applied" : "saved";
  await db()
    .update(jobs)
    .set({ status })
    .where(and(eq(jobs.id, id), eq(jobs.userId, userId)));
}

export async function deleteJob(userId: string, id: string) {
  const deleted = await db()
    .delete(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, userId)))
    .returning({ id: jobs.id });
  if (!deleted.length) throw new UserError(GONE);
}

function firstApplicationId(jobId: string): string {
  const h = createHash("sha256").update(`application\n${jobId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Returns the application for this job, making one only when there is none. */
export async function startApplication(userId: string, input: { id: string; company?: string | null; title?: string | null }): Promise<string> {
  const job = await ownedJob(userId, input.id);
  const existing = await findApplication(userId, job.id);
  if (existing) return existing;
  const company = job.company ?? input.company;
  const roleTitle = job.title ?? input.title;
  if (!company || !roleTitle) throw new UserError("Add the company and the job title to start an application.");
  try {
    // The id comes from the job, so two tabs starting it at once cannot make two.
    return await createApplication(userId, { id: firstApplicationId(job.id), jobId: job.id, company, roleTitle, location: job.location ?? "", deadline: job.deadline, isSample: job.isSample });
  } catch (error) {
    const other = await findApplication(userId, job.id);
    if (other) return other;
    throw error;
  }
}

async function loadBasis(person: Person, id: string) {
  const [job, rows] = await Promise.all([ownedJob(person.id, id), listConfirmedFacts(person.id)]);
  const facts = rows.map(({ id, kind, title, organization, startDate, endDate, detail }): FactInput => ({ id, kind, title, organization, startDate, endDate, detail }));
  const { targetRoles, targetLocations, targetIndustries, graduationMonth, languages, workAuthorizations, timeZone } = person.profile;
  const applicant: Applicant = { targetRoles, targetLocations, targetIndustries, graduationMonth, languages, workAuthorizations, facts };
  return { job, applicant, today: todayIn(timeZone) };
}

/** Adds the new result and drops the earlier one from the same engine together. The newest is the one shown. */
async function saveFit(userId: string, jobId: string, fit: Omit<typeof jobFits.$inferInsert, "userId" | "jobId" | "id">) {
  const id = crypto.randomUUID();
  await db().batch([
    db()
      .insert(jobFits)
      .values({ ...fit, id, userId, jobId }),
    db()
      .delete(jobFits)
      .where(and(eq(jobFits.userId, userId), eq(jobFits.jobId, jobId), eq(jobFits.engine, fit.engine), ne(jobFits.id, id))),
  ]);
}

export async function assessWithRules(person: Person, id: string) {
  const { job, applicant, today } = await loadBasis(person, id);
  const { requirements, ...fit } = assess(job, applicant, today);
  await Promise.all([
    saveFit(person.id, id, { engine: "rules", ...fit }),
    // Read from the text, not changed by the person, so the job keeps its own change date.
    db()
      .update(jobs)
      .set({ requirements, updatedAt: job.updatedAt })
      .where(and(eq(jobs.id, id), eq(jobs.userId, person.id))),
  ]);
}

/** Evidence rules for AI answers: a fact of this person, and at least one piece for every score. */
function checkedDimensions(given: FitDimension[], facts: FactInput[]): FitDimension[] {
  const byId = new Map(facts.map((f) => [f.id, f]));
  return completeDimensions(given).map((d) => {
    // The words shown as the person's come from their own fact, never from the AI's version of it.
    const evidence = d.evidence.flatMap((e) => {
      const fact = e.factId && byId.get(e.factId);
      return fact ? [{ ...e, factText: factText(fact) }] : [];
    });
    return { ...d, evidence, score: evidence.length ? d.score : null };
  });
}

export async function assessWithAI(person: Person, id: string) {
  const { job, applicant, today } = await loadBasis(person, id);
  if (!job.description) throw new UserError("There is no job text for AI to read.");
  if (!applicant.facts.length) throw new UserError("Confirm some career facts first, so there is something to compare.");
  const { targetRoles, targetLocations, targetIndustries, languages, facts } = applicant;
  const { title, company, location } = job;
  const result = await runAI(person.id, "analyze_job", (ai) =>
    ai.analyzeJob({ job: { title, company, location, description: job.description.slice(0, MAX_AI_TEXT) }, profile: { targetRoles, targetLocations, targetIndustries, languages }, facts }),
  );
  if (result.status !== "ok") throw new UserError(result.message);
  const dimensions = checkedDimensions(result.data.dimensions, facts);
  // Eligibility always comes from the rules.
  const { gates } = assess(job, applicant, today);
  await saveFit(person.id, id, { engine: "ai", model: result.model, ...overallFit(dimensions), dimensions, gates });
}
