import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge, EngineBadge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDate, formatDateTime, todayIn } from "@/lib/dates";
import { CV_TEMPLATE_LABELS, PREPARATION_LABELS } from "@/lib/domain/preparation";
import { GATE_LABELS } from "@/lib/jobs/gates";
import { jobName } from "@/lib/jobs/list";
import { approvalBlocks, canApprove, movedOn } from "@/lib/preparation/review";
import { batchTitle, countStatuses, progress } from "@/lib/preparation/status";
import { employerPage, SUBMISSION_CAPABILITIES, SYSTEMS } from "@/lib/preparation/submission";
import { stageLabel } from "@/lib/tracker/stages";
import { plural } from "@/lib/utils";
import { getBatch, type PreparationView } from "@/server/preparation/queries";
import { SponsorshipBadge } from "../../jobs/evidence";
import { STATUS_TONES } from "../tones";
import { ApproveAll } from "./approve-all";
import { Approve, PrepareAnyway, Remove, Retry } from "./row-actions";
import { Runner } from "./runner";
import { SendPanel } from "./send-panel";

export const metadata: Metadata = { title: "Prepare applications" };
/** One job at a time is prepared inside a request of this page. */
export const maxDuration = 60;

const link = "flex min-h-11 items-center font-semibold text-accent-strong underline lg:min-h-8";

export default async function BatchPage({ params }: { params: Promise<{ batchId: string }> }) {
  const user = await requireUser();
  const { batchId } = await params;
  const found = z.uuid().safeParse(batchId).success ? await getBatch(user.id, batchId) : null;
  if (!found) notFound();
  const { batch, rows } = found;
  const { timeZone } = user.profile;
  const today = todayIn(timeZone);
  const counts = countStatuses(rows);
  const { total, done, left } = progress(counts);
  const ready = rows.filter((r) => canApprove(r.reviewed)).map((r) => ({ id: r.id, name: jobName(r.job), letter: r.coverLetter !== null }));
  const review = counts.needs_review;

  return (
    <div className="flex flex-col gap-6 wrap-anywhere">
      <PageHeader
        title={batchTitle(counts)}
        lead={`${CV_TEMPLATE_LABELS[batch.template]} CV${batch.withCoverLetter ? " and a cover letter" : ""} for each job, started ${formatDateTime(batch.createdAt, timeZone)}`}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/prepare">See all batches</Link>
          </Button>
        }
      />
      <Runner batchId={batchId} left={left} done={done} total={total} waiting={counts.queued} />
      <Exhibit
        title={`${plural(rows.length, "job")} in this batch`}
        source="your confirmed career facts and the text of each job post"
        flush
        actions={review > 0 ? <ApproveAll batchId={batchId} ready={ready} blocked={review - ready.length} /> : undefined}
      >
        <ol className="divide-y divide-border border-t border-border">
          {rows.map((row) => (
            <Row key={row.id} row={row} today={today} timeZone={timeZone} />
          ))}
        </ol>
      </Exhibit>
      <Systems />
    </div>
  );
}

function Row({ row, today, timeZone }: { row: PreparationView; today: string; timeZone: string }) {
  const { job, application, cv, reviewed } = row;
  const name = jobName(job);
  const moved = movedOn(reviewed);
  const inReview = row.status === "needs_review" && !moved;
  const blocks = inReview ? approvalBlocks(reviewed) : [];
  const { ruledOut, posting } = row;
  const day = (at: Date) => formatDate(todayIn(timeZone, at));
  const takenDown = posting?.closedAt ? `No longer listed when checked on ${day(posting.closedAt)}. It may have closed.` : null;
  const showChecks = inReview || row.status === "awaiting_user_submission";
  return (
    <li id={`p-${row.id}`} className="flex scroll-mt-4 flex-col gap-3 px-4 py-4 text-sm target:bg-accent-soft lg:px-6">
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-col">
          <h3 className="text-base font-semibold">
            <Link href={`/jobs/${job.id}`} className="text-accent-strong hover:underline">
              {name}
            </Link>
          </h3>
          <p className="flex flex-wrap items-center gap-x-2 text-text-muted">
            {job.location ?? "Location not stated"}
            {job.deadline && `, closes ${formatDate(job.deadline)}`}
            {job.isSample && <SampleBadge />}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={STATUS_TONES[row.status]}>{PREPARATION_LABELS[row.status]}</Badge>
          {moved && <Badge>Application at {stageLabel(reviewed.stage!)}</Badge>}
        </div>
      </div>

      {takenDown && !["awaiting_user_submission", "submitted", "cancelled"].includes(row.status) && <p className="border-l-2 border-danger pl-3 font-semibold text-danger">{takenDown}</p>}

      {row.note && !(takenDown && row.ruledOut && !cv) && <p className={row.status === "failed" ? "text-danger" : "text-text-muted"}>{row.note}</p>}
      {row.status === "failed" && (!job.company || !job.title) && (
        <Link href={`/jobs/${job.id}/edit`} className={link}>
          Edit the job
        </Link>
      )}

      {showChecks && (
        <ul className="flex flex-col gap-1.5">
          {row.fit && (
            <li className="flex flex-wrap items-center gap-2">
              Fit: {row.fit.band}
              {row.fit.score !== null && `, ${row.fit.score} out of 100`} <EngineBadge engine="rules" />
            </li>
          )}
          {job.sponsorship && (
            <li className="flex flex-wrap items-center gap-2">
              Sponsorship: <SponsorshipBadge status={job.sponsorship.status} />
              <Link href={`/jobs/${job.id}`} className={link}>
                See the evidence
              </Link>
            </li>
          )}
          {row.failedGates.map((g) => (
            <li key={g.key} className="border-l-2 border-danger pl-3">
              <span className="font-semibold text-danger">{GATE_LABELS[g.key]}:</span> {g.reason}
              {g.jobQuote && <q className="block text-text-muted">{g.jobQuote}</q>}
            </li>
          ))}
          {row.flaggedGates.map((g) => (
            <li key={g.key} className="border-l-2 border-warning pl-3">
              <span className="font-semibold text-warning">{GATE_LABELS[g.key]}, please check:</span> {g.reason}
            </li>
          ))}
          {cv && row.cvWarnings > 0 && <li className="text-text-muted">{plural(row.cvWarnings, "line")} of the CV may be worth a second look.</li>}
        </ul>
      )}

      {(cv || application) && (
        <nav aria-label={`Documents for ${name}`} className="flex flex-wrap gap-x-4">
          {cv && (
            <>
              <Link href={`/cv/${cv.id}`} className={link}>
                Open the CV
              </Link>
              <Link href={`/prepare/${row.batchId}/${row.id}`} className={link}>
                Compare with your facts
              </Link>
              {row.coverLetter !== null && (
                <Link href={`/prepare/${row.batchId}/${row.id}#letter`} className={link}>
                  {inReview ? "Edit the cover letter" : "Read the cover letter"}
                </Link>
              )}
            </>
          )}
          {application && (
            <Link href={`/applications/${application.id}`} className={link}>
              Open the application
            </Link>
          )}
        </nav>
      )}

      {inReview && blocks.length > 0 && (
        <div className="rounded-md bg-warning-soft px-3 py-2">
          <p className="font-semibold">Before you can approve this</p>
          <ul className="list-disc pl-5">
            {blocks.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {row.status === "awaiting_user_submission" && !moved && cv && (
        <SendPanel
          id={row.id}
          name={name}
          cvId={cv.id}
          letterHref={row.coverLetter !== null ? `/prepare/${row.batchId}/${row.id}/letter` : null}
          url={employerPage(job.url)}
          jobId={job.id}
          system={row.adapter ? SUBMISSION_CAPABILITIES[row.adapter].name : null}
          today={today}
          takenDown={takenDown}
          lastListed={posting && !posting.closedAt ? day(posting.lastSeenAt) : null}
        />
      )}
      {row.status === "submitted" && application && <p>{application.submittedOn ? `You sent it on ${formatDate(application.submittedOn)}.` : "You said you sent it. No date was recorded."}</p>}

      <div className="flex flex-wrap gap-2 empty:hidden">
        {inReview && !ruledOut && cv && <Approve id={row.id} name={name} disabled={blocks.length > 0} />}
        {inReview && ruledOut && <PrepareAnyway id={row.id} name={name} />}
        {(row.status === "failed" || row.status === "cancelled" || (inReview && !cv && !ruledOut)) && <Retry id={row.id} name={name} />}
        {["queued", "needs_review", "failed", "awaiting_user_submission"].includes(row.status) && <Remove id={row.id} name={name} hasCv={cv !== null} />}
      </div>
    </li>
  );
}

function Systems() {
  return (
    <details className="rounded-lg border border-border bg-surface px-4 text-sm lg:px-6">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Why MasterPrep does not send applications</summary>
      <div className="flex flex-col gap-3 pb-4">
        <p className="max-w-prose text-text-muted">Employers’ systems only accept applications from other apps with the employer’s own access. We have none, so you send each one yourself.</p>
        <ul className="flex flex-col gap-1">
          {SYSTEMS.map((s) => (
            <li key={s.adapter}>
              <span className="font-semibold">{s.name}:</span> off. It would need {s.needs}.
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
