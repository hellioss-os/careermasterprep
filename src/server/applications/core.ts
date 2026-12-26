import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { applicationEvents, applications, db, jobs, type Application } from "@/db";
import { UserError } from "@/lib/errors";
import { STAGE_LABELS, type Stage } from "@/lib/domain/stages";
import { formatDate } from "@/lib/dates";

type NewApplication = Pick<typeof applications.$inferInsert, "company" | "roleTitle"> &
  Partial<Pick<typeof applications.$inferInsert, "location" | "stage" | "deadline" | "nextAction" | "nextActionDue" | "id" | "notes" | "jobId" | "submittedOn" | "isSample">>;

/** Creates an application and the first entry of its history together. */
export async function createApplication(userId: string, input: NewApplication): Promise<string> {
  const id = input.id ?? crypto.randomUUID();
  const stage = input.stage ?? "preparing";
  if (input.jobId) {
    const [job] = await db()
      .select({ id: jobs.id })
      .from(jobs)
      .where(and(eq(jobs.id, input.jobId), eq(jobs.userId, userId)));
    if (!job) throw new UserError("That job no longer exists.");
  }
  await db().batch([
    db()
      .insert(applications)
      .values({ ...input, id, userId, stage }),
    db().insert(applicationEvents).values({ userId, applicationId: id, type: "created", toStage: stage }),
  ]);
  if (input.jobId) {
    await db()
      .update(jobs)
      .set({ status: "applied" })
      .where(and(eq(jobs.id, input.jobId), eq(jobs.userId, userId)));
  }
  return id;
}

export async function getOwnedApplication(userId: string, id: string): Promise<Application | null> {
  const [row] = await db()
    .select()
    .from(applications)
    .where(and(eq(applications.id, id), eq(applications.userId, userId)));
  return row ?? null;
}

/**
 * Moves an application and records it. `correction` marks a fix of an earlier mistake, so history
 * keeps both entries. `from` guards against a stale page overwriting a newer change.
 */
export async function changeStage(
  user: { id: string },
  input: { applicationId: string; from: Stage; to: Stage; correction?: boolean; note?: string; messageId?: string; submittedOn?: string | null },
) {
  const current = await getOwnedApplication(user.id, input.applicationId);
  if (!current) throw new UserError("That application no longer exists.");
  if (current.stage !== input.from) {
    throw new UserError(`This application is already at ${STAGE_LABELS[current.stage]}. Reload the page to see the latest.`);
  }
  if (input.from === input.to) throw new UserError("Choose a different stage.");
  // The date comes from the person or stays unknown. When the stage was logged is not when they applied.
  let submittedOn = input.submittedOn ?? current.submittedOn;
  let note = input.note ?? "";
  if (input.to === "preparing") {
    // Not sent, so a submitted date would be false. The history keeps the old one, in case this is the mistake.
    if (submittedOn) note = [note, `The submitted date was ${formatDate(submittedOn)}.`].filter(Boolean).join(" ");
    submittedOn = null;
  }
  // One statement, so two clicks at once cannot move it twice or write history for a move that did not happen.
  const moved = await db().execute(sql`
    with moved as (
      update ${applications}
      set stage = ${input.to}, stage_changed_at = now(), updated_at = now(), submitted_on = ${submittedOn}
      where id = ${input.applicationId} and user_id = ${user.id} and stage = ${input.from}
      returning id
    )
    insert into ${applicationEvents} (user_id, application_id, type, from_stage, to_stage, note, message_id)
    select ${user.id}::uuid, moved.id, ${input.correction ? "stage_corrected" : "stage_changed"}::event_type,
      ${input.from}::application_stage, ${input.to}::application_stage, ${note}, ${input.messageId ?? null}::uuid
    from moved
    returning id
  `);
  if (moved.rows.length === 0) throw new UserError("This application has just changed. Reload the page to see the latest.");
}
