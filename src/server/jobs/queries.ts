import "server-only";
import { and, count, desc, eq, ilike, inArray, or, max } from "drizzle-orm";
import { cache } from "react";
import { applications, careerFacts, db, jobFits, jobs, profiles, type Job, type JobFit } from "@/db";
import { isOutOfDate, rowFit, sortRows, type JobFilters, type JobRow } from "@/lib/jobs/list";
import { z } from "zod";

const isId = (id: string) => z.uuid().safeParse(id).success;

export const getOwnedJob = cache(async (userId: string, id: string): Promise<Job | null> => {
  if (!isId(id)) return null;
  const [row] = await db()
    .select()
    .from(jobs)
    .where(and(eq(jobs.id, id), eq(jobs.userId, userId)));
  return row ?? null;
});

/** When the facts and preferences a fit rests on last changed. Suggested facts are not used, so they do not count. */
async function getBasis(userId: string) {
  const [[facts], [profile], confirmed] = await Promise.all([
    db()
      .select({ at: max(careerFacts.updatedAt) })
      .from(careerFacts)
      .where(and(eq(careerFacts.userId, userId), inArray(careerFacts.status, ["confirmed", "rejected"]))),
    db().select({ at: profiles.updatedAt }).from(profiles).where(eq(profiles.userId, userId)),
    db()
      .select({ id: careerFacts.id })
      .from(careerFacts)
      .where(and(eq(careerFacts.userId, userId), eq(careerFacts.status, "confirmed"))),
  ]);
  const times = [facts?.at, profile?.at].filter((t) => t instanceof Date).map((t) => t.getTime());
  return { changedAt: times.length ? new Date(Math.max(...times)) : null, factIds: new Set(confirmed.map((f) => f.id)) };
}

export async function getJobDetail(userId: string, id: string) {
  if (!isId(id)) return null;
  const [job, fits, [application], basis] = await Promise.all([
    getOwnedJob(userId, id),
    db()
      .select()
      .from(jobFits)
      .where(and(eq(jobFits.jobId, id), eq(jobFits.userId, userId)))
      .orderBy(desc(jobFits.createdAt))
      .limit(1),
    db()
      .select({ id: applications.id, stage: applications.stage })
      .from(applications)
      .where(and(eq(applications.jobId, id), eq(applications.userId, userId)))
      .orderBy(desc(applications.createdAt))
      .limit(1),
    getBasis(userId),
  ]);
  if (!job) return null;
  const fit: JobFit | null = fits[0] ?? null;
  return { job, fit, outOfDate: fit ? isOutOfDate(fit, basis.changedAt, basis.factIds) : false, application: application ?? null };
}

const hostOf = (url: string | null) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

export async function listJobs(userId: string, filters: JobFilters, today: string): Promise<JobRow[]> {
  const like = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
  const match = filters.q ? or(ilike(jobs.title, like), ilike(jobs.company, like), ilike(jobs.location, like)) : undefined;
  const where = and(eq(jobs.userId, userId), eq(jobs.status, filters.status), match);
  const [rows, fits, basis] = await Promise.all([
    db()
      .select({
        id: jobs.id,
        title: jobs.title,
        company: jobs.company,
        location: jobs.location,
        source: jobs.source,
        status: jobs.status,
        url: jobs.url,
        deadline: jobs.deadline,
        postedOn: jobs.postedOn,
        createdAt: jobs.createdAt,
        isSample: jobs.isSample,
      })
      .from(jobs)
      .where(where),
    db()
      .selectDistinctOn([jobFits.jobId], {
        jobId: jobFits.jobId,
        score: jobFits.score,
        coverage: jobFits.coverage,
        dimensions: jobFits.dimensions,
        gates: jobFits.gates,
        createdAt: jobFits.createdAt,
      })
      .from(jobFits)
      .innerJoin(jobs, eq(jobs.id, jobFits.jobId))
      .where(and(eq(jobFits.userId, userId), where))
      .orderBy(jobFits.jobId, desc(jobFits.createdAt)),
    getBasis(userId),
  ]);
  const byJob = new Map(fits.map((f) => [f.jobId, f]));
  const list = rows.map(({ url, ...row }): JobRow => {
    const fit = byJob.get(row.id);
    return { ...row, host: hostOf(url), fit: fit ? rowFit(fit, row.deadline, today, isOutOfDate(fit, basis.changedAt, basis.factIds)) : null };
  });
  return sortRows(list, filters.sort, today);
}

/** Every job in short form, for the page title and the counts on the filters. */
export async function listJobSummaries(userId: string) {
  return db().select({ status: jobs.status, deadline: jobs.deadline, title: jobs.title, company: jobs.company }).from(jobs).where(eq(jobs.userId, userId));
}

export async function countConfirmedFacts(userId: string): Promise<number> {
  const [row] = await db()
    .select({ n: count() })
    .from(careerFacts)
    .where(and(eq(careerFacts.userId, userId), eq(careerFacts.status, "confirmed")));
  return row?.n ?? 0;
}
