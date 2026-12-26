import { daysBetween, relativeDay } from "@/lib/dates";
import { ACTIVE_STAGES, isClosed, STAGES, type Stage } from "@/lib/domain/stages";
import { nextDate, type TrackedApplication } from "./next";
import { countWord, shortName } from "./words";

export type ListedApplication = TrackedApplication & { location: string; updatedAt: Date };

const GROUPS = ["active", "closed", "all"] as const;
export type StageFilter = Stage | (typeof GROUPS)[number];
export type ListState = { stage: StageFilter; q: string; sort: "due" | "recent" };

const isStageFilter = (value: unknown): value is StageFilter => ([...GROUPS, ...STAGES] as unknown[]).includes(value);

export function parseListState(params: Record<string, string | string[] | undefined>): ListState {
  const one = (key: string) => [params[key]].flat()[0];
  const stage = one("stage");
  return {
    stage: isStageFilter(stage) ? stage : "active",
    q: (one("q") ?? "").trim().slice(0, 100),
    sort: one("sort") === "recent" ? "recent" : "due",
  };
}

export function listHref({ stage, q, sort }: ListState): string {
  const params = new URLSearchParams();
  if (stage !== "active") params.set("stage", stage);
  if (q) params.set("q", q);
  if (sort !== "due") params.set("sort", sort);
  return params.size ? `/applications?${params}` : "/applications";
}

const inFilter = (stage: Stage, filter: StageFilter) =>
  filter === "all" || (filter === "active" ? !isClosed(stage) : filter === "closed" ? isClosed(stage) : stage === filter);

export function selectApplications<T extends ListedApplication>(applications: T[], { stage, q, sort }: ListState): T[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const latest = (a: T, b: T) => b.updatedAt.getTime() - a.updatedAt.getTime();
  return applications
    .filter((a) => {
      const text = `${a.company} ${a.roleTitle}`.toLowerCase();
      return inFilter(a.stage, stage) && words.every((w) => text.includes(w));
    })
    .sort((a, b) => (sort === "due" ? (nextDate(a) ?? "9999").localeCompare(nextDate(b) ?? "9999") : 0) || latest(a, b));
}

export function countStages(applications: { stage: Stage }[]): Record<StageFilter, number> {
  const count = (filter: StageFilter) => applications.filter((a) => inFilter(a.stage, filter)).length;
  return Object.fromEntries([...GROUPS, ...STAGES].map((f) => [f, count(f)])) as Record<StageFilter, number>;
}

export function listTitle(applications: ListedApplication[], today: string): string {
  if (applications.length === 0) return "Track your first application here";
  const counts = countStages(applications);
  const { active, closed } = counts;
  if (active === 0) return `No application is active, ${countWord(closed)} ${closed === 1 ? "is" : "are"} closed`;
  const late = applications.filter((a) => {
    const day = nextDate(a);
    return day !== null && daysBetween(today, day) < 0;
  }).length;
  if (late) {
    return active === 1 ? "Your one active application is overdue" : `${countWord(late, true)} of your ${active} active applications ${late === 1 ? "is" : "are"} overdue`;
  }
  const lead = `${countWord(active, true)} ${active === 1 ? "application is" : "applications are"} active`;
  if (counts.offer) return `${lead}, ${countWord(counts.offer)} with an offer`;
  if (counts.interview) return `${lead}, ${countWord(counts.interview)} at interview`;
  if (counts.prepared) return `${lead}, ${countWord(counts.prepared)} prepared but not sent`;
  return lead;
}

export function applicationTitle(a: ListedApplication & { submittedOn: string | null }, today: string): string {
  const company = shortName(a.company);
  switch (a.stage) {
    case "preparing": {
      if (!a.deadline) return `You are preparing your ${company} application`;
      const days = daysBetween(today, a.deadline);
      if (days < 0) return `The ${company} deadline has passed`;
      if (days === 0) return `Today is the last day to apply to ${company}`;
      return `${days} ${days === 1 ? "day" : "days"} left to apply to ${company}`;
    }
    case "prepared":
      return `Your ${company} application is prepared but not sent yet`;
    case "screening":
      return `${company} is reviewing your application`;
    case "submitted":
      return a.submittedOn && a.submittedOn <= today ? `You applied to ${company} ${relativeDay(a.submittedOn, today)}` : `You are waiting to hear from ${company}`;
    case "assessment":
      return `You are at the assessment stage with ${company}`;
    case "interview":
      return `You are interviewing with ${company}`;
    case "offer":
      return `You have an offer from ${company}`;
    case "accepted":
      return `You accepted the offer from ${company}`;
    case "rejected":
      return `${company} did not take this application further`;
    case "withdrawn":
      return `You withdrew your application to ${company}`;
  }
}

/** The source line under a panel of applications. */
export function sourceLine(applications: { isSample: boolean }[]): string {
  const total = applications.length;
  const samples = applications.filter((a) => a.isSample).length;
  const noun = `${total} ${total === 1 ? "application" : "applications"}`;
  if (samples === 0) return `${noun} you logged`;
  return samples === total ? `${noun}, sample data` : `${noun}, ${samples} of them sample data`;
}

/** The stage a person most often moves to next, or null at the end of the line. */
export function usualNextStage(stage: Stage): Stage | null {
  if (stage === "offer") return "accepted";
  const at = (ACTIVE_STAGES as readonly Stage[]).indexOf(stage);
  return at === -1 ? null : (ACTIVE_STAGES[at + 1] ?? null);
}
