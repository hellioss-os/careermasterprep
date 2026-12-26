import "server-only";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { applications, careerFacts, cvVersions, db, documents, jobs } from "@/db";
import type { FactInput } from "@/lib/ai/types";
import type { TruthJob } from "@/lib/cv/truth";
import type { Stage } from "@/lib/domain/stages";

export async function listVersions(userId: string) {
  const [versions, used] = await Promise.all([
    db()
      .select({
        id: cvVersions.id,
        name: cvVersions.name,
        content: cvVersions.content,
        template: cvVersions.template,
        documentId: cvVersions.documentId,
        isSample: cvVersions.isSample,
        updatedAt: cvVersions.updatedAt,
        jobTitle: jobs.title,
        jobCompany: jobs.company,
        jobDescription: jobs.description,
        jobRequirements: jobs.requirements,
        jobId: jobs.id,
        fileName: documents.fileName,
      })
      .from(cvVersions)
      .leftJoin(jobs, and(eq(jobs.id, cvVersions.jobId), eq(jobs.userId, userId)))
      .leftJoin(documents, and(eq(documents.id, cvVersions.documentId), eq(documents.userId, userId)))
      .where(eq(cvVersions.userId, userId))
      .orderBy(desc(cvVersions.updatedAt)),
    db()
      .select({ cvVersionId: applications.cvVersionId, company: applications.company })
      .from(applications)
      .where(and(eq(applications.userId, userId), isNotNull(applications.cvVersionId))),
  ]);
  return versions.map((v) => ({ ...v, usedBy: used.filter((u) => u.cvVersionId === v.id).map((u) => u.company) }));
}

export async function getOwnedVersion(userId: string, id: string) {
  const [row] = await db()
    .select()
    .from(cvVersions)
    .where(and(eq(cvVersions.id, id), eq(cvVersions.userId, userId)));
  return row ?? null;
}

export type VersionUse = { id: string; company: string; roleTitle: string; stage: Stage };
export const applicationsUsing = (userId: string, versionId: string): Promise<VersionUse[]> =>
  db()
    .select({ id: applications.id, company: applications.company, roleTitle: applications.roleTitle, stage: applications.stage })
    .from(applications)
    .where(and(eq(applications.cvVersionId, versionId), eq(applications.userId, userId)))
    .orderBy(desc(applications.updatedAt));

/** Jobs a CV can be made for. Dismissed ones are left out. */
export const listJobChoices = (userId: string) =>
  db()
    .select({ id: jobs.id, title: jobs.title, company: jobs.company })
    .from(jobs)
    .where(and(eq(jobs.userId, userId), inArray(jobs.status, ["saved", "applied"])))
    .orderBy(desc(jobs.createdAt));
export type JobChoice = Awaited<ReturnType<typeof listJobChoices>>[number];

export async function truthJob(userId: string, jobId: string | null): Promise<TruthJob | null> {
  if (!jobId) return null;
  const [job] = await db()
    .select({ title: jobs.title, company: jobs.company, description: jobs.description, requirements: jobs.requirements })
    .from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.userId, userId)));
  return job ? toTruthJob(job) : null;
}

export const toTruthJob = (job: { title: string | null; company: string | null; description: string; requirements: { skills: { text: string }[] } | null }): TruthJob => ({
  title: job.title,
  company: job.company,
  description: job.description,
  skills: job.requirements?.skills.map((s) => s.text) ?? [],
});

/** Only what the editor needs, so nothing else about a fact is sent to the browser. */
export const toFactInput = (f: FactInput): FactInput => ({
  id: f.id,
  kind: f.kind,
  title: f.title,
  organization: f.organization,
  startDate: f.startDate,
  endDate: f.endDate,
  detail: f.detail,
});

export const factsFromDocument = (userId: string, documentId: string) =>
  db()
    .select({ status: careerFacts.status })
    .from(careerFacts)
    .where(and(eq(careerFacts.sourceDocumentId, documentId), eq(careerFacts.userId, userId)));
