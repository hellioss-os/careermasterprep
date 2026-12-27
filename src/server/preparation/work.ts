import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { cvVersions, db, preparationBatches, preparations } from "@/db";
import { runAI } from "@/lib/ai";
import type { CurrentUser } from "@/lib/auth/user";
import { formatDate, todayIn } from "@/lib/dates";
import type { CvTemplate, PreparationStatus } from "@/lib/domain/preparation";
import { STAGE_LABELS } from "@/lib/domain/stages";
import { UserError } from "@/lib/errors";
import { currentGates, jobName } from "@/lib/jobs/list";
import { checkedLetter, outlineLetter } from "@/lib/preparation/letter";
import { against } from "@/lib/preparation/review";
import { STUCK_MINUTES } from "@/lib/preparation/status";
import { isSent } from "@/lib/tracker/stages";
import { plural } from "@/lib/utils";
import { toFactInput, toTruthJob } from "@/server/cv/queries";
import { createTailoredCv } from "@/server/cv/tailor";
import { listConfirmedFacts } from "@/server/facts/queries";
import { assessWithRules, startApplication } from "@/server/jobs/core";
import { getJobDetail } from "@/server/jobs/queries";
import { claimNext, limitReached, move, ownsCv, type Claim } from "./core";
import { attemptsOf, NOTHING_MADE, postingOf } from "./queries";

export type StepResult =
  | { state: "worked"; job: string; status: PreparationStatus }
  /** Another tab is on the last one. */
  | { state: "busy" }
  | { state: "limited"; message: string }
  | { state: "done" };

/** Someone else has taken this row over, so this request must not touch it again. */
class LostClaim extends Error {}

/** Prepares one waiting job of a batch and returns. The page calls this again until nothing is left, so closing it only pauses. */
export async function prepareNext(user: CurrentUser, batchId: string): Promise<StepResult> {
  const [batch] = await db()
    .select()
    .from(preparationBatches)
    .where(and(eq(preparationBatches.id, batchId), eq(preparationBatches.userId, user.id)));
  if (!batch) throw new UserError("That batch no longer exists.");
  const claim = await claimNext(user.id, batchId, STUCK_MINUTES);
  if (!claim) return whyNothing(user.id, batchId);

  let job = "This job";
  const end = async (to: "needs_review" | "failed", note: string): Promise<StepResult> => {
    if (!(await move(user.id, { id: claim.id, from: ["preparing"], to, actor: "app", event: note, note, startedAt: claim.startedAt }))) throw new LostClaim();
    return { state: "worked", job, status: to };
  };
  try {
    const [found, attempts] = await Promise.all([freshDetail(user, claim.jobId), attemptsOf(user.id, claim.id)]);
    job = jobName(found.job);
    if (attempts.tooMany) return await end("failed", "It was interrupted several times. Try again, and keep this page open while it works.");
    if (found.application && isSent(found.application.stage)) return await end("failed", `Your application is already at ${STAGE_LABELS[found.application.stage]}, so there is nothing to prepare.`);

    const today = todayIn(user.profile.timeZone);
    const failed = found.fit ? currentGates(found.fit, found.job, today).filter((g) => g.verdict === "fail") : [];
    const posting = await postingOf(found.job.postingId);
    const closedAt = posting?.closedAt ?? null;
    const why = against({ failedGates: failed.length, closedAt, anywayAt: attempts.anywayAt });
    if (why && !claim.cvVersionId) {
      return await end("needs_review", `${NOTHING_MADE}, because ${why === "closed" ? `it was no longer listed when checked on ${formatDate(todayIn(user.profile.timeZone, closedAt!))}` : "the posting rules you out as stated"}.`);
    }

    const applicationId = await startApplication(user.id, { id: claim.jobId });
    await keep(claim, user.id, { applicationId });

    const person = { id: user.id, timeZone: user.profile.timeZone, fullName: user.profile.fullName, email: user.email };
    const cv = await cvFor(person, { ...claim, note: claim.note || attempts.lastNote }, attempts.firstStart, cvName(found.job), batch.template);
    await keep(claim, user.id, { cvVersionId: cv.id, note: cv.note });

    if (batch.withCoverLetter && claim.coverLetter === null) {
      const letter = await writeLetter(user, found, today);
      await keep(claim, user.id, { coverLetter: letter.text, coverLetterEngine: letter.engine });
    }
    return await end("needs_review", cv.note);
  } catch (error) {
    if (error instanceof LostClaim) return { state: "busy" };
    if (!(error instanceof UserError)) console.error("preparation failed", { name: error instanceof Error ? error.name : "unknown" });
    const reason = error instanceof UserError ? error.message : "Something went wrong while this was being prepared. Try again.";
    return end("failed", reason).catch((lost) => {
      if (lost instanceof LostClaim) return { state: "busy" } as const;
      throw lost;
    });
  }
}

async function whyNothing(userId: string, batchId: string): Promise<StepResult> {
  const left = await db()
    .select({ status: preparations.status, stuck: sql<boolean>`${preparations.startedAt} < now() - ${STUCK_MINUTES} * interval '1 minute'` })
    .from(preparations)
    .where(and(eq(preparations.batchId, batchId), eq(preparations.userId, userId), sql`${preparations.status} in ('queued', 'preparing')`));
  const waiting = left.filter((r) => r.status === "queued" || r.stuck).length;
  if (waiting) return { state: "limited", message: limitReached(waiting) };
  return left.length ? { state: "busy" } : { state: "done" };
}

/** The job with a fit that rests on today's facts and profile. */
async function freshDetail(user: CurrentUser, jobId: string) {
  const first = await getJobDetail(user.id, jobId);
  if (!first) throw new UserError("That job no longer exists.");
  if (first.fit && !first.outOfDate) return first;
  await assessWithRules(user, jobId);
  return (await getJobDetail(user.id, jobId)) ?? first;
}

/** Writes down what exists so far, so an interrupted attempt carries on from there. */
async function keep(claim: Claim, userId: string, values: Partial<Pick<typeof preparations.$inferInsert, "applicationId" | "cvVersionId" | "note" | "coverLetter" | "coverLetterEngine">>) {
  const rows = await db()
    .update(preparations)
    .set(values)
    .where(and(eq(preparations.id, claim.id), eq(preparations.userId, userId), eq(preparations.status, "preparing"), sql`${preparations.startedAt} = ${claim.startedAt}::timestamptz`))
    .returning({ id: preparations.id });
  if (!rows.length) throw new LostClaim();
}

const cvName = (job: { title: string | null; company: string | null }) => jobName(job).slice(0, 100);

async function cvFor(person: Parameters<typeof createTailoredCv>[0], claim: Claim, firstStart: Date | null, name: string, template: CvTemplate): Promise<{ id: string; note: string }> {
  if (claim.cvVersionId && (await ownsCv(person.id, claim.cvVersionId))) return { id: claim.cvVersionId, note: claim.note };
  if (firstStart) {
    // An earlier attempt may have stopped between making the CV and writing down its id.
    const [orphan] = await db()
      .select({ id: cvVersions.id })
      .from(cvVersions)
      .where(
        and(
          eq(cvVersions.userId, person.id),
          eq(cvVersions.jobId, claim.jobId),
          eq(cvVersions.name, name),
          gte(cvVersions.createdAt, firstStart),
          sql`not exists (select 1 from ${preparations} p where p.cv_version_id = ${cvVersions.id})`,
        ),
      )
      .orderBy(desc(cvVersions.createdAt))
      .limit(1);
    if (orphan) return { id: orphan.id, note: "Making this CV was interrupted. Check its summary: a sentence your facts do not support may have been left out." };
  }
  const made = await createTailoredCv(person, { jobId: claim.jobId, name, template });
  return { id: made.cvVersionId, note: aboutCv(made.pageCount, made.summaryLeftOut) };
}

/** What the person has to know about a CV that was just made. */
function aboutCv(pageCount: number | null, leftOut: string[]): string {
  const missing = leftOut.map((s) => `“${s}”`).join(" ");
  return [
    pageCount === null ? "" : `The CV came out at ${plural(pageCount, "page")}.`,
    leftOut.length ? `Left out of your summary, because no confirmed fact supports ${leftOut.length === 1 ? "it" : "them"}: ${missing}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

type Detail = Awaited<ReturnType<typeof freshDetail>>;

async function writeLetter(user: CurrentUser, { job, fit }: Detail, today: string): Promise<{ text: string; engine: "ai" | "rules" }> {
  const facts = (await listConfirmedFacts(user.id)).map(toFactInput);
  const { fullName } = user.profile;
  const { title, company, location, description } = job;
  // startApplication has already refused a job without these two.
  const basis = { job: { title: title ?? "", company: company ?? "" }, facts, fullName, today };
  const result = await runAI(user.id, "cover_letter", (ai) => ai.draftCoverLetter({ job: { title, company, location, description: description.slice(0, 20_000) }, facts, fullName }));
  const checked = result.status === "ok" ? checkedLetter({ ...basis, letter: result.data, truthJob: toTruthJob(job) }) : null;
  if (checked) return { text: checked, engine: "ai" };
  const matched = fit?.dimensions.flatMap((d) => d.evidence.flatMap((e) => e.factId ?? [])) ?? [];
  return { text: outlineLetter({ ...basis, matched }), engine: "rules" };
}
