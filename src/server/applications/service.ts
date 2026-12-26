import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { applicationEvents, applications, cvVersions, db, jobs, messages } from "@/db";
import { todayIn } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { changeStage, createApplication, getOwnedApplication } from "./core";
import type { correctStageSchema, doneSchema, editApplicationSchema, linkCvSchema, moveStageSchema, newApplicationSchema, nextActionSchema } from "./schemas";

type Actor = { id: string; timeZone: string };
const GONE = "That application no longer exists.";
const owned = (userId: string, id: string) => and(eq(applications.id, id), eq(applications.userId, userId));

export function checkSubmittedOn(user: Actor, day: string | null) {
  if (day && day > todayIn(user.timeZone)) throw new UserError("The submitted date cannot be in the future.");
}

export async function addApplication(user: Actor, { submittedOn, ...input }: z.output<typeof newApplicationSchema>) {
  checkSubmittedOn(user, submittedOn);
  return createApplication(user.id, { ...input, submittedOn: input.stage === "preparing" ? null : submittedOn });
}

export async function editApplication(user: Actor, { id, updatedAt, ...input }: z.output<typeof editApplicationSchema>) {
  checkSubmittedOn(user, input.submittedOn ?? null);
  const rows = await db()
    .update(applications)
    .set(input)
    // The browser keeps milliseconds and the database microseconds.
    .where(and(owned(user.id, id), sql`date_trunc('milliseconds', ${applications.updatedAt}) = ${updatedAt}::timestamptz`))
    .returning({ id: applications.id });
  if (rows.length) return;
  if (!(await getOwnedApplication(user.id, id))) throw new UserError(GONE);
  throw new UserError("This application was changed somewhere else after you opened it, so your changes were not saved over it. Copy anything you need, then reload the page.");
}

export async function setNextAction(user: Actor, { id, nextAction, nextActionDue }: z.output<typeof nextActionSchema>) {
  const rows = await db().update(applications).set({ nextAction, nextActionDue }).where(owned(user.id, id)).returning({ id: applications.id });
  if (rows.length === 0) throw new UserError(GONE);
}

/** Clears the next action and keeps it in the history. One statement, so a double click records it once. */
export async function completeNextAction(user: Actor, { id, nextAction }: z.output<typeof doneSchema>) {
  const done = await db().execute(sql`
    with current as (
      select id, next_action from ${applications}
      where id = ${id} and user_id = ${user.id} and next_action = ${nextAction} and next_action <> ''
      for update
    ), cleared as (
      update ${applications} a set next_action = '', next_action_due = null, updated_at = now()
      from current where a.id = current.id
      returning a.id
    )
    insert into ${applicationEvents} (user_id, application_id, type, note)
    select ${user.id}::uuid, current.id, 'note'::event_type, 'Done: ' || current.next_action
    from current join cleared on cleared.id = current.id
    returning id
  `);
  if (done.rows.length === 0) throw new UserError("That next action is already done or has changed. Reload the page to see the latest.");
}

export async function moveStage(user: Actor, { id, from, to, submittedByMe, submittedOn }: z.output<typeof moveStageSchema>) {
  if (to === "submitted" && !submittedByMe) throw new UserError("Confirm that you submitted it yourself. MasterPrep does not submit applications.");
  checkSubmittedOn(user, submittedOn ?? null);
  await changeStage(user, { applicationId: id, from, to, submittedOn: to === "submitted" ? submittedOn : undefined });
}

export async function correctStage(user: Actor, { id, from, to, note }: z.output<typeof correctStageSchema>) {
  await changeStage(user, { applicationId: id, from, to, note, correction: true });
}

export async function linkCv(user: Actor, { id, cvVersionId }: z.output<typeof linkCvSchema>) {
  const [application, cv] = await Promise.all([
    getOwnedApplication(user.id, id),
    cvVersionId
      ? db()
          .select({ name: cvVersions.name })
          .from(cvVersions)
          .where(and(eq(cvVersions.id, cvVersionId), eq(cvVersions.userId, user.id)))
          .then((rows) => rows[0])
      : null,
  ]);
  if (!application) throw new UserError(GONE);
  if (cvVersionId && !cv) throw new UserError("That CV version no longer exists.");
  if (application.cvVersionId === cvVersionId) return;
  // The name is copied, because history should still make sense after a CV is renamed or deleted.
  const note = cv ? `Linked the CV “${cv.name}”` : "Removed the linked CV";
  await db().batch([
    db().update(applications).set({ cvVersionId }).where(owned(user.id, id)),
    db().insert(applicationEvents).values({ userId: user.id, applicationId: id, type: "cv_linked", note }),
  ]);
}

/** Deletes the application with its history and pasted messages. The job goes back to saved if nothing else uses it. */
export async function deleteApplication(user: Actor, id: string) {
  const application = await getOwnedApplication(user.id, id);
  if (!application) throw new UserError(GONE);
  await db().batch([
    db()
      .delete(messages)
      .where(and(eq(messages.applicationId, id), eq(messages.userId, user.id))),
    db().delete(applications).where(owned(user.id, id)),
    db()
      .update(jobs)
      .set({ status: "saved" })
      .where(
        and(
          application.jobId ? eq(jobs.id, application.jobId) : sql`false`,
          eq(jobs.userId, user.id),
          eq(jobs.status, "applied"),
          sql`not exists (select 1 from ${applications} other where other.job_id = ${jobs.id} and other.user_id = ${user.id})`,
        ),
      ),
  ]);
}
