import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDateTime } from "@/lib/dates";
import { CV_TEMPLATE_LABELS, PREPARATION_LABELS, PREPARATION_STATUSES } from "@/lib/domain/preparation";
import { jobName } from "@/lib/jobs/list";
import { batchTitle, progress } from "@/lib/preparation/status";
import { countWord } from "@/lib/tracker/words";
import { plural } from "@/lib/utils";
import { listBatches } from "@/server/preparation/queries";
import { JobTabs } from "../jobs/job-tabs";
import { STATUS_TONES } from "./tones";

export const metadata: Metadata = { title: "Prepared applications" };

const NAMED = 3;

function title(batches: Awaited<ReturnType<typeof listBatches>>) {
  const sum = (status: "needs_review" | "awaiting_user_submission") => batches.reduce((n, b) => n + b.counts[status], 0);
  const waiting = batches.reduce((n, b) => n + progress(b.counts).left, 0);
  const [review, send] = [sum("needs_review"), sum("awaiting_user_submission")];
  if (!batches.length) return "Prepare several applications at once, then review each one";
  if (review) return `${countWord(review, true)} ${review === 1 ? "application needs" : "applications need"} your review`;
  if (waiting) return `${countWord(waiting, true)} ${waiting === 1 ? "job is" : "jobs are"} waiting to be prepared`;
  if (send) return `${countWord(send, true)} ${send === 1 ? "application is" : "applications are"} ready for you to send`;
  return "Nothing is waiting for you here";
}

export default async function PreparePage() {
  const user = await requireUser();
  const batches = await listBatches(user.id);
  return (
    <>
      <JobTabs current="prepare" />
      <PageHeader
        title={title(batches)}
        lead="Each job gets its own CV. You approve it, and you send it on the employer’s page."
        actions={
          batches.length ? (
            <Button asChild>
              <Link href="/jobs">Choose more jobs</Link>
            </Button>
          ) : undefined
        }
      />
      {batches.length === 0 ? (
        <Exhibit title="No batches yet">
          <EmptyState
            title="Start by choosing jobs"
            action={
              <Button asChild>
                <Link href="/jobs/discover">Find jobs to prepare</Link>
              </Button>
            }
          >
            Select up to 20 jobs and prepare them together. Nothing is sent to an employer from here.
          </EmptyState>
        </Exhibit>
      ) : (
        <Exhibit title="Batches, newest first" source="jobs you chose to prepare" flush className="wrap-anywhere">
          <ul className="divide-y divide-border border-t border-border">
            {batches.map((b) => (
              <li key={b.id}>
                <Link href={`/prepare/${b.id}`} className="flex flex-col gap-2 px-4 py-4 -outline-offset-2 hover:bg-bg lg:px-6">
                  <span className="font-semibold text-accent-strong">{batchTitle(b.counts)}</span>
                  <span className="text-sm">
                    {b.jobs.length === 0
                      ? "Every job was removed or stopped."
                      : `${b.jobs.slice(0, NAMED).map(jobName).join("; ")}${b.jobs.length > NAMED ? `; and ${b.jobs.length - NAMED} more` : ""}`}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {PREPARATION_STATUSES.filter((s) => b.counts[s]).map((s) => (
                      <Badge key={s} tone={STATUS_TONES[s]}>
                        {PREPARATION_LABELS[s]}: {b.counts[s]}
                      </Badge>
                    ))}
                  </span>
                  <span className="text-xs text-text-muted">
                    {formatDateTime(b.createdAt, user.profile.timeZone)}, {plural(b.jobs.length, "job")}, {CV_TEMPLATE_LABELS[b.template].toLowerCase()} CV{b.withCoverLetter ? " with a cover letter" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Exhibit>
      )}
    </>
  );
}
