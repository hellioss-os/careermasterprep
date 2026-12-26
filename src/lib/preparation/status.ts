import type { PreparationStatus } from "@/lib/domain/preparation";
import type { Stage } from "@/lib/domain/stages";
import { countWord } from "@/lib/tracker/words";

export type Actor = "person" | "app";

/** Every move that exists, and who may make it. Only a person can approve or say that something was sent. */
const MOVES: Record<PreparationStatus, Partial<Record<PreparationStatus, Actor>>> = {
  queued: { preparing: "app", cancelled: "person" },
  // To itself: taken up again after a page was closed in the middle.
  preparing: { preparing: "app", needs_review: "app", failed: "app" },
  // Submitted from here: the person sent it without approving it first, and says so in the tracker.
  needs_review: { approved: "person", queued: "person", cancelled: "person", submitted: "person" },
  approved: { awaiting_user_submission: "app", submitted: "person" },
  awaiting_user_submission: { submitted: "person", needs_review: "person", cancelled: "person" },
  // Only to correct a mistake.
  submitted: { awaiting_user_submission: "person", needs_review: "person" },
  failed: { queued: "person", cancelled: "person" },
  cancelled: { queued: "person" },
};

export const canMove = (from: PreparationStatus, to: PreparationStatus, actor: Actor) => MOVES[from][to] === actor;
export const movesTo = (to: PreparationStatus, actor: Actor) => (Object.keys(MOVES) as PreparationStatus[]).filter((from) => canMove(from, to, actor));

/** The statuses in which a job counts as in work. The same list as the unique index in the schema. */
export const OPEN_STATUSES = ["queued", "preparing", "needs_review", "approved", "awaiting_user_submission"] as const satisfies readonly PreparationStatus[];

/** What a stage change made by the person means for the preparation behind that application. Null when it means nothing. */
export function followStage(to: Stage): { from: PreparationStatus[]; to: PreparationStatus } | null {
  if (to === "submitted") return { from: ["needs_review", "approved", "awaiting_user_submission"], to: "submitted" };
  if (to === "prepared") return { from: ["submitted"], to: "awaiting_user_submission" };
  if (to === "preparing") return { from: ["submitted", "awaiting_user_submission"], to: "needs_review" };
  return null;
}

/** The note on the move back to the queue that lets a preparation go on past a failed eligibility check. */
export const ANYWAY = "You chose to prepare it although the posting rules you out as stated.";

/** Times one job may be started before it counts as failed. */
export const MAX_ATTEMPTS = 3;
/** Longer than any request may run, so nobody is still working on it. */
export const STUCK_MINUTES = 3;
/** Jobs one person may have prepared in 24 hours. */
export const DAILY_LIMIT = 60;

export type Counts = Record<PreparationStatus, number>;
export function countStatuses(rows: { status: PreparationStatus }[]): Counts {
  const counts: Counts = { queued: 0, preparing: 0, needs_review: 0, approved: 0, awaiting_user_submission: 0, submitted: 0, failed: 0, cancelled: 0 };
  for (const { status } of rows) counts[status]++;
  return counts;
}

/** Cancelled rows are not part of the work. */
export function progress(c: Counts) {
  const total = c.queued + c.preparing + c.needs_review + c.approved + c.awaiting_user_submission + c.submitted + c.failed;
  return { total, done: total - c.queued - c.preparing, left: c.queued + c.preparing };
}

export function batchTitle(c: Counts): string {
  const { total, done, left } = progress(c);
  const n = (count: number, one: string, many: string) => `${countWord(count, true)} ${count === 1 ? one : many}`;
  if (left) return done ? `${countWord(left, true)} of ${total} jobs ${left === 1 ? "is" : "are"} still to be prepared` : `${n(left, "job is", "jobs are")} waiting to be prepared`;
  if (c.needs_review) return n(c.needs_review, "application needs your review", "applications need your review");
  if (c.approved + c.awaiting_user_submission) return n(c.approved + c.awaiting_user_submission, "application is ready for you to send", "applications are ready for you to send");
  if (c.failed) return n(c.failed, "job could not be prepared", "jobs could not be prepared");
  if (total) return total === 1 ? "You sent the application in this batch" : "You sent every application in this batch";
  return "Nothing in this batch is in work";
}
