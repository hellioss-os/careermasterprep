import { daysBetween, formatDate, relativeDay } from "@/lib/dates";
import { isClosed, STAGE_LABELS, type Stage } from "@/lib/domain/stages";
import { canSuggest } from "@/lib/messages/classify";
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
  kind: "deadline" | "action" | "suggestion";
  /** Null when there is no date. A suggestion never has one: it waits for an answer now. */
  date: string | null;
  title: string;
  company: string;
  roleTitle: string;
  stage: Stage;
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
export const openDeadline = (a: Pick<TrackedApplication, "stage" | "deadline">) => (a.stage === "preparing" ? a.deadline : null);
export const openActionDate = (a: Pick<TrackedApplication, "stage" | "nextAction" | "nextActionDue">) =>
  isClosed(a.stage) || !a.nextAction ? null : a.nextActionDue;

export function nextDate(a: TrackedApplication): string | null {
  return [openDeadline(a), openActionDate(a)].filter((d) => d !== null).sort()[0] ?? null;
}

export function whatIsNext(
  applications: TrackedApplication[],
  suggestions: { messageId: string; applicationId: string; stage: Stage }[],
  today: string,
): NextItem[] {
  const items: NextItem[] = [];
  for (const a of applications) {
    if (isClosed(a.stage)) continue;
    const common = { company: a.company, roleTitle: a.roleTitle, stage: a.stage, isSample: a.isSample, href: `/applications/${a.id}` };
    const deadline = openDeadline(a);
    if (deadline) items.push({ ...common, key: `d-${a.id}`, kind: "deadline", date: deadline, title: `Submit your application to ${a.company}` });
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
  const order = (i: NextItem) => i.date ?? (i.kind === "suggestion" ? today : "9999");
  return items.sort((a, b) => order(a).localeCompare(order(b)) || a.company.localeCompare(b.company));
}

/** One sentence about the most pressing thing. `items` comes from whatIsNext. */
export function dashboardTitle(applications: TrackedApplication[], items: NextItem[], today: string): string {
  const active = applications.filter((a) => !isClosed(a.stage));
  if (applications.length === 0) return "Start with one role you want to apply for";
  if (active.length === 0) return "No application is active, so add the next role";

  const within = (i: NextItem, from: number, to: number) => i.date !== null && daysBetween(today, i.date) >= from && daysBetween(today, i.date) <= to;
  const name = (i: NextItem) => shortName(i.company);

  const late = items.filter((i) => within(i, -Infinity, -1));
  if (late.length > 1) return `${countWord(late.length, true)} dates have passed, ${name(late[0]!)} first`;
  if (late[0]) return late[0].kind === "deadline" ? `The ${name(late[0])} deadline has passed` : `One task for ${name(late[0])} is overdue`;

  const soon = items.filter((i) => within(i, 0, SOON_DAYS));
  const deadlines = soon.filter((i) => i.kind === "deadline");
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

  const only = active.length === 1 ? shortName(active[0]!.company) : null;
  if (items.length === 0) return only ? `Give your ${only} application a next step` : `Give your ${active.length} active applications a next step`;
  return only ? `Nothing is due within a week for ${only}` : `Nothing is due within a week across ${active.length} active applications`;
}
