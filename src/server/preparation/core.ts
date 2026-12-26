import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { applicationEvents, applications, cvVersions, db, jobs, postings, preparationBatches, preparationEvents, preparations } from "@/db";
import { STAGE_LABELS } from "@/lib/domain/stages";
import type { PreparationStatus } from "@/lib/domain/preparation";
import { UserError } from "@/lib/errors";
import { jobName } from "@/lib/jobs/list";
import { approvalBlocks } from "@/lib/preparation/review";
import { ANYWAY, canMove, DAILY_LIMIT, movesTo, OPEN_STATUSES, type Actor } from "@/lib/preparation/status";
import { isSent } from "@/lib/tracker/stages";
import { plural } from "@/lib/utils";
import { changeStage, listOf } from "@/server/applications/core";
import { checkSubmittedOn } from "@/server/applications/service";
import * as posting from "@/server/discovery/core";
import { loadPreparations, type PreparationView } from "./queries";
import type { Selection } from "./schemas";

export type Preparer = { id: string; timeZone: string };
export const GONE = "That preparation no longer exists.";
const CHANGED = "This has just changed. Reload the page to see the latest.";
const dayAgo = () => new Date(Date.now() - 24 * 60 * 60 * 1000);

/** Makes a batch with one waiting preparation per job. Nothing is written for an employer here, and nothing is sent. */
export async function createBatch(user: { id: string }, { postingIds, jobIds, template, withCoverLetter }: Selection): Promise<string> {
  const mine = jobIds.length
    ? await db()
        .select({ id: jobs.id })
        .from(jobs)
        .where(and(eq(jobs.userId, user.id), inArray(jobs.id, jobIds)))
    : [];
  if (mine.length < jobIds.length) throw new UserError("One of those jobs no longer exists. Reload the page and choose again.");
  // Before anything is saved, so that one closed vacancy does not leave half of the choice behind.
  const closed = postingIds.length
    ? await db()
        .select({ title: postings.title, company: postings.company })
        .from(postings)
        .leftJoin(jobs, and(eq(jobs.postingId, postings.id), eq(jobs.userId, user.id)))
        .where(and(inArray(postings.id, postingIds), isNotNull(postings.closedAt), isNull(jobs.id)))
    : [];
  if (closed.length) throw new UserError(`The employer has taken this down since you opened the list: ${closed.map(jobName).join("; ")}. Remove it from your selection and try again.`);
  // One after another: the same role on two boards is one job, and the second has to find the first.
  const saved: string[] = [];
  for (const id of postingIds) saved.push(await posting.savePosting(user.id, id));
  const chosen = [...new Set([...saved, ...jobIds])];

  const [rows, open, applied, today] = await Promise.all([
    db()
      .select({ id: jobs.id, title: jobs.title, company: jobs.company })
      .from(jobs)
      .where(and(eq(jobs.userId, user.id), inArray(jobs.id, chosen))),
    db()
      .select({ jobId: preparations.jobId })
      .from(preparations)
      .where(and(eq(preparations.userId, user.id), inArray(preparations.jobId, chosen), inArray(preparations.status, [...OPEN_STATUSES]))),
    db()
      .select({ jobId: applications.jobId, stage: applications.stage })
      .from(applications)
      .where(and(eq(applications.userId, user.id), inArray(applications.jobId, chosen)))
      .orderBy(desc(applications.createdAt)),
    db().$count(preparations, and(eq(preparations.userId, user.id), gte(preparations.createdAt, dayAgo()), sql`${preparations.status} <> 'cancelled'`)),
  ]);
  const inWork = new Set(open.map((p) => p.jobId));
  const skipped = new Map<string, string>();
  for (const id of chosen) {
    const stage = applied.find((a) => a.jobId === id)?.stage;
    if (inWork.has(id)) skipped.set(id, "Left out: this job is already being prepared.");
    else if (stage && isSent(stage)) skipped.set(id, `Left out: your application is already at ${STAGE_LABELS[stage]}.`);
  }
  const names = (ids: string[]) => ids.map((id) => jobName(rows.find((r) => r.id === id) ?? { title: null, company: null })).join("; ");
  const nothingLeft = (ids: string[]) => new UserError(`Nothing new to prepare. Already in work or applied for: ${names(ids)}.`);
  const fresh = chosen.filter((id) => !skipped.has(id));
  if (!fresh.length) throw nothingLeft(chosen);
  if (today + fresh.length > DAILY_LIMIT) {
    const left = Math.max(0, DAILY_LIMIT - today);
    throw new UserError(`You can prepare ${DAILY_LIMIT} jobs in 24 hours. ${left ? `You have ${left} left, so choose fewer.` : "Try again tomorrow."}`);
  }

  const batchId = crypto.randomUUID();
  const position = new Map(chosen.map((id, i) => [id, i]));
  await db().batch([
    db().insert(preparationBatches).values({ id: batchId, userId: user.id, template, withCoverLetter }),
    // Another tab may have taken one of these jobs a moment ago. The unique index decides.
    db()
      .insert(preparations)
      .values(fresh.map((jobId) => ({ userId: user.id, batchId, jobId, position: position.get(jobId)! })))
      .onConflictDoNothing(),
    db().execute(sql`
      insert into ${preparationEvents} (user_id, preparation_id, actor, to_status, note)
      select user_id, id, 'person', 'queued', 'You chose this job.' from ${preparations} where batch_id = ${batchId} and user_id = ${user.id}
    `),
  ]);
  const made = await db()
    .select({ jobId: preparations.jobId })
    .from(preparations)
    .where(and(eq(preparations.batchId, batchId), eq(preparations.userId, user.id)));
  const taken = new Set(made.map((m) => m.jobId));
  for (const id of fresh) if (!taken.has(id)) skipped.set(id, "Left out: this job is already being prepared.");
  if (!made.length) {
    await db()
      .delete(preparationBatches)
      .where(and(eq(preparationBatches.id, batchId), eq(preparationBatches.userId, user.id)));
    throw nothingLeft(chosen);
  }
  if (skipped.size) {
    // Kept in the batch as cancelled rows, so the page can say which jobs were left out and why.
    const left = [...skipped].map(([jobId, note]) => ({ id: crypto.randomUUID(), userId: user.id, batchId, jobId, note, status: "cancelled" as const, position: position.get(jobId)! }));
    await db().batch([
      db().insert(preparations).values(left),
      db()
        .insert(preparationEvents)
        .values(left.map((p) => ({ userId: user.id, preparationId: p.id, actor: "app" as const, toStatus: p.status, note: p.note }))),
    ]);
  }
  return batchId;
}

const isUniqueViolation = (error: unknown): boolean => error instanceof Error && (("code" in error && error.code === "23505") || isUniqueViolation(error.cause));

type Move = {
  id: string;
  from: readonly PreparationStatus[];
  to: PreparationStatus;
  actor: Actor;
  /** Goes into the history. */
  event: string;
  /** Shown on the row. Left as it is when not given. */
  note?: string;
  /** The claim this belongs to, so a request that lost its claim changes nothing. */
  startedAt?: string;
};

/** One statement: the move and its record happen together, or neither does. False when the row was not in one of the `from` statuses. */
export async function move(userId: string, { id, from, to, actor, event, note, startedAt }: Move): Promise<boolean> {
  if (!from.length || !from.every((f) => canMove(f, to, actor))) throw new Error(`No such move: ${from.join(" or ")} to ${to} by ${actor}`);
  try {
    const done = await db().execute(sql`
      with old as (
        select id, status from ${preparations}
        where id = ${id} and user_id = ${userId} and status in (${listOf(from)}) ${startedAt ? sql`and started_at = ${startedAt}::timestamptz` : sql``}
        for update
      ), moved as (
        update ${preparations} p set status = ${to}, updated_at = now() ${note === undefined ? sql`` : sql`, note = ${note}`}
        from old where p.id = old.id
        returning p.id, old.status
      )
      insert into ${preparationEvents} (user_id, preparation_id, actor, from_status, to_status, note)
      select ${userId}::uuid, id, ${actor}, status, ${to}, ${event} from moved
      returning id
    `);
    return done.rows.length > 0;
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("This job is already being prepared in another row.");
    throw error;
  }
}

async function moveOrExplain(userId: string, input: Move) {
  if (await move(userId, input)) return;
  const row = await getOwned(userId, input.id);
  if (!row) throw new UserError(GONE);
  throw new UserError(CHANGED);
}

async function getOwned(userId: string, id: string) {
  const [row] = await db()
    .select()
    .from(preparations)
    .where(and(eq(preparations.id, id), eq(preparations.userId, userId)));
  return row ?? null;
}

/** Cancels what has not started. What is being worked on finishes, and what is done stays. */
export async function stopBatch(userId: string, batchId: string): Promise<number> {
  const [batch] = await db()
    .update(preparationBatches)
    .set({ cancelledAt: new Date() })
    .where(and(eq(preparationBatches.id, batchId), eq(preparationBatches.userId, userId)))
    .returning({ id: preparationBatches.id });
  if (!batch) throw new UserError("That batch no longer exists.");
  const stopped = await db().execute(sql`
    with stopped as (
      update ${preparations} set status = 'cancelled', note = 'You stopped the batch before this one started.', updated_at = now()
      where batch_id = ${batchId} and user_id = ${userId} and status = 'queued'
      returning id
    )
    insert into ${preparationEvents} (user_id, preparation_id, actor, from_status, to_status, note)
    select ${userId}::uuid, id, 'person', 'queued', 'cancelled', 'You stopped the batch.' from stopped
    returning id
  `);
  return stopped.rows.length;
}

export const remove = (userId: string, id: string) =>
  moveOrExplain(userId, { id, from: movesTo("cancelled", "person"), to: "cancelled", actor: "person", event: "You removed it.", note: "You removed it from this batch." });

/** Back to the queue: after a failure, after it was cancelled, or when its CV is gone. */
export async function retry(userId: string, id: string) {
  const [row] = await loadPreparations(userId, { id });
  if (!row) throw new UserError(GONE);
  if (row.status === "needs_review" && row.cv) throw new UserError("This one already has its CV. Open it to make changes.");
  await moveOrExplain(userId, { id, from: ["failed", "cancelled", "needs_review"], to: "queued", actor: "person", event: "You asked to try again.", note: "" });
}

export async function prepareAnyway(userId: string, id: string) {
  const [row] = await loadPreparations(userId, { id });
  if (!row) throw new UserError(GONE);
  if (row.status !== "needs_review" || !row.ruledOut) throw new UserError(CHANGED);
  await moveOrExplain(userId, { id, from: ["needs_review"], to: "queued", actor: "person", event: ANYWAY, note: row.cv ? undefined : "" });
}

/**
 * Approves the documents: the application becomes Prepared and gets this CV, and the preparation waits for the person to
 * send it. One statement, holding the application, so a change of its stage at the same moment cannot be lost.
 */
async function approveRow(userId: string, row: PreparationView) {
  const done = await db().execute(sql`
    with app as (
      select id, stage, cv_version_id from ${applications}
      where id = ${row.application!.id} and user_id = ${userId} and stage in ('preparing', 'prepared')
      for update
    ), approved as (
      update ${preparations} p set status = 'awaiting_user_submission', updated_at = now()
      from app where p.id = ${row.id} and p.user_id = ${userId} and p.status = 'needs_review' and p.application_id = app.id
        and p.cv_version_id = ${row.cv!.id} and p.cover_letter is not distinct from ${row.coverLetter}
      returning p.id
    ), linked as (
      update ${applications} a set stage = 'prepared', cv_version_id = ${row.cv!.id}, updated_at = now(),
        stage_changed_at = case when app.stage = 'prepared' then a.stage_changed_at else now() end
      from app, approved where a.id = app.id
      returning a.id
    ), staged as (
      insert into ${applicationEvents} (user_id, application_id, type, from_stage, to_stage, note)
      select ${userId}::uuid, app.id, 'stage_changed', app.stage, 'prepared', 'You approved the documents. Nothing has been sent.'
      from app, approved where app.stage = 'preparing'
    ), cv_noted as (
      insert into ${applicationEvents} (user_id, application_id, type, note)
      select ${userId}::uuid, app.id, 'cv_linked', ${`Linked the CV “${row.cv!.name}”`}
      from app, approved where app.cv_version_id is distinct from ${row.cv!.id}::uuid
    )
    insert into ${preparationEvents} (user_id, preparation_id, actor, from_status, to_status, note, created_at)
    select ${userId}::uuid, approved.id, step.actor, step.from_status, step.to_status, step.note, clock_timestamp() + step.n * interval '1 millisecond'
    from approved, (values
      (0, 'person', 'needs_review', 'approved', 'You approved the documents.'),
      (1, 'app', 'approved', 'awaiting_user_submission', 'Waiting for you to send it.')
    ) as step (n, actor, from_status, to_status, note)
    returning id
  `);
  return done.rows.length > 0;
}

export async function approve(user: Preparer, id: string) {
  const [row] = await loadPreparations(user.id, { id });
  if (!row) throw new UserError(GONE);
  if (row.status !== "needs_review") throw new UserError(CHANGED);
  const blocks = approvalBlocks(row.reviewed);
  if (blocks.length) throw new UserError(blocks.join(" "));
  if (!(await approveRow(user.id, row))) throw new UserError(CHANGED);
}

/** Approves the rows the person saw in the list. One that has since gained a problem is left alone and named. */
export async function approveAll(user: Preparer, batchId: string, ids: string[]): Promise<{ approved: number; left: string[] }> {
  const rows = (await loadPreparations(user.id, { batchId })).filter((r) => ids.includes(r.id));
  if (rows.length < new Set(ids).size) throw new UserError(GONE);
  const results = await Promise.all(rows.map(async (row) => row.status === "needs_review" && approvalBlocks(row.reviewed).length === 0 && (await approveRow(user.id, row))));
  return { approved: results.filter(Boolean).length, left: rows.filter((_, i) => !results[i]).map((r) => jobName(r.job)) };
}

/** Takes an approval back, so the CV or the letter can be changed. */
export async function reopen(user: Preparer, id: string) {
  const [row] = await loadPreparations(user.id, { id });
  if (!row) throw new UserError(GONE);
  if (row.status !== "awaiting_user_submission") throw new UserError(CHANGED);
  if (row.application?.stage === "prepared") {
    await changeStage(user, { applicationId: row.application.id, from: "prepared", to: "preparing", note: "You took the approval back to make changes." });
  } else await moveOrExplain(user.id, { id, from: ["awaiting_user_submission"], to: "needs_review", actor: "person", event: "You took the approval back." });
}

/** The only way from here to Submitted. It goes through changeStage, so the application and the preparation move together. */
export async function markSent(user: Preparer, { id, submittedOn }: { id: string; submittedByMe: true; submittedOn: string | null }) {
  checkSubmittedOn(user, submittedOn);
  const [row] = await loadPreparations(user.id, { id });
  if (!row) throw new UserError(GONE);
  if (row.status !== "awaiting_user_submission") throw new UserError(CHANGED);
  if (!row.application) throw new UserError("The application was deleted, so there is nothing to mark as submitted.");
  if (isSent(row.application.stage)) throw new UserError(`This application is already at ${STAGE_LABELS[row.application.stage]}.`);
  await changeStage(user, { applicationId: row.application.id, from: row.application.stage, to: "submitted", submittedOn });
}

/** An empty letter means none goes with this application. */
export async function saveLetter(userId: string, { id, text, before }: { id: string; text: string; before: string }) {
  const rows = await db()
    .update(preparations)
    .set({ coverLetter: text || null })
    .where(and(eq(preparations.id, id), eq(preparations.userId, userId), eq(preparations.status, "needs_review"), sql`coalesce(${preparations.coverLetter}, '') = ${before}`))
    .returning({ id: preparations.id });
  if (rows.length) return;
  const row = await getOwned(userId, id);
  if (!row) throw new UserError(GONE);
  throw new UserError(
    row.status === "needs_review"
      ? "This letter was changed somewhere else after you opened it, so yours was not saved over it. Copy your text, then reload the page."
      : "This one is not open for changes. Reload the page to see the latest.",
  );
}

export type Claim = { id: string; batchId: string; jobId: string; applicationId: string | null; cvVersionId: string | null; coverLetter: string | null; note: string; startedAt: string };

/** Takes one waiting row, or one left behind by a closed page. Two tabs asking at once never get the same one. */
export async function claimNext(userId: string, batchId: string, stuckMinutes: number): Promise<Claim | null> {
  const { rows } = await db().execute<Record<string, string | null>>(sql`
    with next as (
      select id, status from ${preparations}
      where batch_id = ${batchId} and user_id = ${userId}
        and (status = 'queued' or (status = 'preparing' and started_at < now() - ${stuckMinutes} * interval '1 minute'))
        and (select count(*) from ${preparationEvents} e where e.user_id = ${userId} and e.to_status = 'preparing' and e.created_at > now() - interval '24 hours') < ${DAILY_LIMIT}
      order by position limit 1
      for update skip locked
    ), claimed as (
      update ${preparations} p set status = 'preparing', started_at = clock_timestamp(), note = case when p.cv_version_id is null then '' else p.note end, updated_at = now()
      from next where p.id = next.id
      returning p.*, next.status as from_status
    ), noted as (
      insert into ${preparationEvents} (user_id, preparation_id, actor, from_status, to_status, note)
      select user_id, id, 'app', from_status, 'preparing', case when from_status = 'queued' then '' else 'Started again after it was interrupted.' end from claimed
    )
    select id, batch_id, job_id, application_id, cv_version_id, cover_letter, note, started_at::text as started_at from claimed
  `);
  const row = rows[0];
  if (!row) return null;
  return { id: row.id!, batchId: row.batch_id!, jobId: row.job_id!, applicationId: row.application_id ?? null, cvVersionId: row.cv_version_id ?? null, coverLetter: row.cover_letter ?? null, note: row.note ?? "", startedAt: row.started_at! };
}

export async function ownsCv(userId: string, id: string): Promise<boolean> {
  const rows = await db()
    .select({ id: cvVersions.id })
    .from(cvVersions)
    .where(and(eq(cvVersions.id, id), eq(cvVersions.userId, userId)));
  return rows.length > 0;
}

export const limitReached = (jobsLeft: number) => `You have reached the limit of ${plural(DAILY_LIMIT, "job")} in 24 hours. ${plural(jobsLeft, "job")} will wait here until you come back.`;
