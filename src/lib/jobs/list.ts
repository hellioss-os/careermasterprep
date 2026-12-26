import type { Job } from "@/db/schema";
import { daysBetween } from "@/lib/dates";
import { fitBand, type FitDimension, type FitGate } from "@/lib/domain/fit";
import { plural } from "@/lib/utils";
import { deadlineGate } from "./gates";

export const JOB_STATUSES = ["saved", "applied", "dismissed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
export const SORTS = { deadline: "Deadline, soonest first", added: "Date added, newest first", fit: "Fit, strongest first" } as const;
export type Sort = keyof typeof SORTS;

export type JobFilters = { status: JobStatus; q: string; sort: Sort };
type Params = Record<string, string | string[] | undefined>;

export function readFilters(params: Params): JobFilters {
  const one = (key: string) => [params[key]].flat()[0] ?? "";
  const status = JOB_STATUSES.find((s) => s === one("status")) ?? "saved";
  return { status, q: one("q").replaceAll("\0", "").trim().slice(0, 100), sort: Object.hasOwn(SORTS, one("sort")) ? (one("sort") as Sort) : "deadline" };
}

export function filterHref(filters: JobFilters, change: Partial<JobFilters> = {}): string {
  const { status, q, sort } = { ...filters, ...change };
  const params = new URLSearchParams();
  if (status !== "saved") params.set("status", status);
  if (q) params.set("q", q);
  if (sort !== "deadline") params.set("sort", sort);
  return params.size ? `/jobs?${params}` : "/jobs";
}

type SavedFit = { score: number | null; coverage: number; dimensions: FitDimension[]; gates: FitGate[]; createdAt: Date };

/** The saved gates with today's answer for the deadline. */
export const currentGates = (fit: SavedFit, job: Pick<Job, "deadline" | "description">, today: string): FitGate[] => [...fit.gates.filter((g) => g.key !== "deadline"), deadlineGate(job, today)];

/** Facts deleted since the check leave no change date behind, so the evidence is looked at too. */
export function isOutOfDate(fit: Pick<SavedFit, "createdAt" | "dimensions">, changedAt: Date | null, factIds: ReadonlySet<string>): boolean {
  if (changedAt && changedAt > fit.createdAt) return true;
  return fit.dimensions.some((d) => d.evidence.some((e) => e.factId !== null && !factIds.has(e.factId)));
}

export type JobRow = Pick<Job, "id" | "title" | "company" | "location" | "source" | "status" | "deadline" | "postedOn" | "createdAt" | "isSample"> & {
  host: string | null;
  fit: { band: string; score: number | null; failed: FitGate["key"][]; outOfDate: boolean } | null;
};

export const rowFit = (fit: SavedFit, deadline: string | null, today: string, outOfDate: boolean): JobRow["fit"] => {
  const band = fitBand(fit.score, fit.coverage);
  return {
    band,
    score: band === "Not enough information" ? null : fit.score,
    failed: currentGates(fit, { deadline, description: "" }, today).flatMap((g) => (g.verdict === "fail" ? [g.key] : [])),
    outOfDate,
  };
};

/** Open deadlines first, then jobs without one, then closed ones. A failed eligibility gate puts a job last in the fit order. */
export function sortRows(rows: JobRow[], sort: Sort, today: string): JobRow[] {
  const newest = (a: JobRow, b: JobRow) => b.createdAt.getTime() - a.createdAt.getTime();
  if (sort === "added") return rows.toSorted(newest);
  if (sort === "fit") {
    const value = (r: JobRow) => (!r.fit || r.fit.failed.length ? -2 : (r.fit.score ?? -1));
    return rows.toSorted((a, b) => value(b) - value(a) || newest(a, b));
  }
  const group = (r: JobRow) => (!r.deadline ? 1 : r.deadline < today ? 2 : 0);
  return rows.toSorted((a, b) => group(a) - group(b) || (a.deadline ?? "").localeCompare(b.deadline ?? "") || newest(a, b));
}

export const jobName = (job: { title: string | null; company: string | null }) =>
  job.title && job.company ? `${job.title} at ${job.company}` : (job.title ?? (job.company ? `Role at ${job.company}` : "Untitled job"));

/** The title of the list, worked out from every saved job and not only the ones on screen. */
export function listTitle(all: Pick<JobRow, "status" | "deadline" | "title" | "company">[], today: string): string {
  if (!all.length) return "Add a job to see what it asks for and how you fit";
  const saved = all.filter((r) => r.status === "saved");
  if (!saved.length) return "No saved jobs are waiting for your decision";
  const soon = saved.filter((r) => r.deadline && daysBetween(today, r.deadline) >= 0 && daysBetween(today, r.deadline) <= 7);
  if (soon.length === 1) {
    const left = daysBetween(today, soon[0]!.deadline!);
    return `${jobName(soon[0]!)} closes ${left === 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}`;
  }
  if (soon.length > 1) return `${soon.length} of your ${saved.length} saved jobs close within 7 days`;
  return saved.length === 1 ? "1 saved job is waiting for your decision" : `${plural(saved.length, "saved job")} are waiting for your decision`;
}
