import { daysBetween, formatDate, relativeDay } from "@/lib/dates";
import { isClosed, STAGE_LABELS, type Stage } from "@/lib/domain/stages";
import { canSuggest } from "@/lib/messages/classify";
import { isSent } from "./stages";
import { countWord, shortName } from "./words";

export type TrackedApplication = {
  id: string;
  company: string;
  roleTitle: string;
  stage: Stage;
  deadline: string | null;
  nextAction: string;
  nextActionDue: string | null;
  isSample: boolean;
};

export type NextItem = {
  key: string;
  kind: "deadline" | "action" | "suggestion" | "send" | "review" | "resume";
  /** Null when there is no date. A suggestion, a review or a paused batch never has one: it waits for the person now. */
  date: string | null;
  title: string;
  company: string;
  /** Empty for a batch, which covers several roles. */
  roleTitle: string;
  stage: Stage | null;
  /** Preparations in a batch that wait for the person. */
  count?: number;
  /** The stage a suggestion points to. */
  suggested?: Stage;
  href: string;
  isSample: boolean;
};

export const SOON_DAYS = 7;

/** The words that make a date stand out. The tone only repeats them. */
export function due(day: string, today: string): { label: string; tone: "danger" | "warning" | null } {
  const days = daysBetween(today, day);
  if (days < 0) return { label: `Overdue by ${-days} ${days === -1 ? "day" : "days"}`, tone: "danger" };
  if (days > SOON_DAYS) return { label: `Due ${formatDate(day)}`, tone: null };
  return { label: `Due ${relativeDay(day, today)}`, tone: days === 0 ? "danger" : "warning" };
}

/** The deadline is the last day to apply, so it stops mattering once the application is in. */
export const openDeadline = (a: Pick<TrackedApplication, "stage" | "deadline">) => (isSent(a.stage) ? null : a.deadline);
export const openActionDate = (a: Pick<TrackedApplication, "stage" | "nextAction" | "nextActionDue">) =>
  isClosed(a.stage) || !a.nextAction ? null : a.nextActionDue;

export function nextDate(a: TrackedApplication): string | null {
  return [openDeadline(a), openActionDate(a)].filter((d) => d !== null).sort()[0] ?? null;
}

/** What is open in one batch of preparations. */
export type OpenBatch = { batchId: string; review: number; waiting: number; onlyCompany: string | null };
type Waiting = {
  batches: OpenBatch[];
  /** Where to send each prepared application from, by application id. */
  sendFrom: Record<string, string>;
};

const NOW: NextItem["kind"][] = ["suggestion", "review", "resume", "send"];

export function whatIsNext(
  applications: TrackedApplication[],
  suggestions: { messageId: string; applicationId: string; stage: Stage }[],
  today: string,
  { batches, sendFrom }: Waiting = { batches: [], sendFrom: {} },
): NextItem[] {
  const items: NextItem[] = [];
  for (const b of batches) {
    const common = { date: null, company: b.onlyCompany ?? "", roleTitle: "", stage: null, isSample: false, href: `/prepare/${b.batchId}` };
    const some = (n: number) => `${countWord(n)} ${n === 1 ? "application" : "applications"}`;
    if (b.review) items.push({ ...common, key: `r-${b.batchId}`, kind: "review", count: b.review, title: b.review === 1 && b.onlyCompany ? `Review your ${shortName(b.onlyCompany)} application before you approve it` : `Review ${some(b.review)} before you approve ${b.review === 1 ? "it" : "them"}` });
    if (b.waiting) items.push({ ...common, key: `w-${b.batchId}`, kind: "resume", count: b.waiting, title: `Continue preparing ${some(b.waiting)}` });
  }
  for (const a of applications) {
    if (isClosed(a.stage)) continue;
    const common = { company: a.company, roleTitle: a.roleTitle, stage: a.stage, isSample: a.isSample, href: `/applications/${a.id}` };
    const deadline = openDeadline(a);
    if (a.stage === "prepared") {
      items.push({ ...common, key: `p-${a.id}`, kind: "send", date: deadline, title: `Send your application to ${a.company}`, href: sendFrom[a.id] ?? common.href });
    } else if (deadline) items.push({ ...common, key: `d-${a.id}`, kind: "deadline", date: deadline, title: `Submit your application to ${a.company}` });
    if (a.nextAction) items.push({ ...common, key: `a-${a.id}`, kind: "action", date: a.nextActionDue, title: a.nextAction });
    for (const s of suggestions) {
      if (s.applicationId !== a.id || !canSuggest(a.stage, s.stage)) continue;
      items.push({
        ...common,
        key: `s-${s.messageId}`,
        kind: "suggestion",
        date: null,
        suggested: s.stage,
        title: s.stage === "rejected" ? `Check whether ${a.company} turned this application down` : `Check whether ${a.company} moved you to ${STAGE_LABELS[s.stage]}`,
        href: `/applications/${a.id}#message-${s.messageId}`,
      });
    }
  }
  const order = (i: NextItem) => i.date ?? (NOW.includes(i.kind) ? today : "9999");
  return items.sort((a, b) => order(a).localeCompare(order(b)) || a.company.localeCompare(b.company));
}

/** Both are about the last day to apply. */
const isDeadline = (i: NextItem) => i.kind === "deadline" || i.kind === "send";
const reviewTitle = (n: number) => `${countWord(n, true)} ${n === 1 ? "application needs" : "applications need"} your review before you send ${n === 1 ? "it" : "them"}`;

/** One sentence about the most pressing thing. `items` comes from whatIsNext. */
export function dashboardTitle(applications: TrackedApplication[], items: NextItem[], today: string): string {
  const active = applications.filter((a) => !isClosed(a.stage));
  const review = items.reduce((n, i) => n + (i.kind === "review" ? (i.count ?? 0) : 0), 0);
  if (applications.length === 0) return review ? reviewTitle(review) : "Start with one role you want to apply for";
  if (active.length === 0) return review ? reviewTitle(review) : "No application is active, so add the next role";

  const within = (i: NextItem, from: number, to: number) => i.date !== null && daysBetween(today, i.date) >= from && daysBetween(today, i.date) <= to;
  const name = (i: NextItem) => shortName(i.company);

  const late = items.filter((i) => within(i, -Infinity, -1));
  if (late.length > 1) return `${countWord(late.length, true)} dates have passed, ${name(late[0]!)} first`;
  if (late[0]) return isDeadline(late[0]) ? `The ${name(late[0])} deadline has passed` : `One task for ${name(late[0])} is overdue`;

  const soon = items.filter((i) => within(i, 0, SOON_DAYS));
  const deadlines = soon.filter((i) => isDeadline(i));
  if (deadlines.length > 1) return `${countWord(deadlines.length, true)} deadlines fall within a week, ${name(deadlines[0]!)} first`;
  if (deadlines.length > 0 && soon.length > 1) return `${countWord(soon.length, true)} dates fall within a week, ${name(soon[0]!)} first`;
  if (deadlines[0]) return `The ${name(deadlines[0])} deadline is ${relativeDay(deadlines[0].date!, today)}`;
  if (soon.length > 1) return `${countWord(soon.length, true)} tasks are due within a week, ${name(soon[0]!)} first`;
  if (soon[0]) return `One task for ${name(soon[0])} is due ${relativeDay(soon[0].date!, today)}`;

  const waiting = items.filter((i) => i.kind === "suggestion");
  if (waiting.length > 1) return `${countWord(waiting.length, true)} messages suggest a stage change, ${name(waiting[0]!)} first`;
  if (waiting[0]) {
    return waiting[0].suggested === "rejected"
      ? `A message suggests ${name(waiting[0])} turned you down`
      : `A message suggests ${name(waiting[0])} moved you to ${STAGE_LABELS[waiting[0].suggested!]}`;
  }

  if (review) return reviewTitle(review);
  const unsent = items.filter((i) => i.kind === "send");
  if (unsent.length > 1) return `${countWord(unsent.length, true)} applications are prepared but not sent, ${name(unsent[0]!)} first`;
  if (unsent[0]) return `Your ${name(unsent[0])} application is prepared but not sent`;

  const only = active.length === 1 ? shortName(active[0]!.company) : null;
  if (items.length === 0) return only ? `Give your ${only} application a next step` : `Give your ${active.length} active applications a next step`;
  return only ? `Nothing is due within a week for ${only}` : `Nothing is due within a week across ${active.length} active applications`;
}
