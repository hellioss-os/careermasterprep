import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge, EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { factLabel } from "@/lib/cv/labels";
import { dateRange } from "@/lib/cv/dates";
import { formatDateTime } from "@/lib/dates";
import { PREPARATION_LABELS } from "@/lib/domain/preparation";
import { jobName } from "@/lib/jobs/list";
import { compareWithFacts } from "@/lib/preparation/compare";
import { listConfirmedFacts } from "@/server/facts/queries";
import { listEvents, loadPreparations } from "@/server/preparation/queries";
import { STATUS_TONES } from "../../tones";
import { LetterEditor } from "./letter-editor";

export const metadata: Metadata = { title: "Review the documents" };

export default async function ReviewPage({ params }: { params: Promise<{ batchId: string; id: string }> }) {
  const user = await requireUser();
  const { batchId, id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [[row], facts, events] = await Promise.all([loadPreparations(user.id, { id }), listConfirmedFacts(user.id), listEvents(user.id, id)]);
  if (!row || row.batchId !== batchId) notFound();
  const { lines, unused } = row.cv?.content ? compareWithFacts(row.cv.content, facts) : { lines: [], unused: [] };
  const changed = lines.filter((l) => l.changed).length;

  return (
    <div className="flex flex-col gap-6 wrap-anywhere">
      <PageHeader
        title={!row.cv ? `No CV has been made for ${jobName(row.job)}` : !lines.length ? "This CV has no lines to compare yet" : changed ? `${changed} of ${lines.length} CV lines are worded differently from your facts` : "Every CV line uses the words of your own facts"}
        lead={
          <div className="flex flex-wrap items-center gap-2">
            {jobName(row.job)}
            <Badge tone={STATUS_TONES[row.status]}>{PREPARATION_LABELS[row.status]}</Badge>
          </div>
        }
        actions={
          <>
            <Button asChild>
              <Link href={`/prepare/${batchId}#p-${id}`}>Back to the batch</Link>
            </Button>
            {row.cv && (
              <Button variant="secondary" asChild>
                <Link href={`/cv/${row.cv.id}`}>Edit the CV</Link>
              </Button>
            )}
          </>
        }
      />
      <Exhibit title="Your facts and this CV, side by side" source="your confirmed career facts" flush>
        {lines.length === 0 ? (
          <div className="px-4 lg:px-6">
            <EmptyState title="Nothing to compare yet">The CV appears here once it has been made.</EmptyState>
          </div>
        ) : (
          <>
            <div aria-hidden className="hidden grid-cols-2 gap-6 border-y border-border bg-bg px-6 py-2 text-xs font-semibold text-text-muted md:grid">
              <p>What you confirmed</p>
              <p>What this CV says</p>
            </div>
            <ul className="divide-y divide-border border-t border-border md:border-t-0">
              {lines.map((l) => (
                <li key={l.id} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-2 md:gap-6 lg:px-6">
                  <div>
                    <p className="text-xs font-semibold text-text-muted md:sr-only">What you confirmed</p>
                    {l.facts.length === 0 ? (
                      <p className="text-danger">No confirmed fact is linked to this line.</p>
                    ) : (
                      l.facts.map((f) => (
                        <div key={f.id} className="flex flex-col">
                          <p className="font-semibold">{factLabel(f)}</p>
                          {f.detail && <p className="whitespace-pre-wrap text-text-muted">{f.detail}</p>}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-1">
                    <p className="text-xs font-semibold text-text-muted md:sr-only">What this CV says</p>
                    <p>{l.text}</p>
                    {l.changed && <Badge tone="warning">Reworded</Badge>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Exhibit>
      {unused.length > 0 && (
        <Exhibit title="Left out of this CV" source="confirmed facts that no line uses">
          <ul className="list-disc pl-5 text-sm">
            {unused.map((f) => (
              <li key={f.id}>
                {factLabel(f)}
                {(f.startDate || f.endDate) && `, ${dateRange(f.startDate, f.endDate)}`}
              </li>
            ))}
          </ul>
        </Exhibit>
      )}
      {(row.coverLetter !== null || (row.withCoverLetter && row.cv)) && (
        <div id="letter" className="scroll-mt-4">
          <Exhibit title="Cover letter" actions={row.coverLetter !== null && row.coverLetterEngine ? <EngineBadge engine={row.coverLetterEngine} /> : undefined}>
            <LetterEditor key={row.coverLetter} id={id} letter={row.coverLetter ?? ""} ai={row.coverLetterEngine === "ai"} editable={row.status === "needs_review"} href={`/prepare/${batchId}/${id}/letter`} />
          </Exhibit>
        </div>
      )}
      <Exhibit title="What happened" source="recorded when each step was made here" flush>
        <ol className="divide-y divide-border border-t border-border text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between sm:gap-4 lg:px-6">
              <p>
                <span className="font-semibold">{PREPARATION_LABELS[e.toStatus]}</span>, by {e.actor === "person" ? "you" : "MasterPrep"}
                {e.note && <span className="block text-text-muted">{e.note}</span>}
              </p>
              <time dateTime={e.createdAt.toISOString()} className="shrink-0 text-text-muted">
                {formatDateTime(e.createdAt, user.profile.timeZone)}
              </time>
            </li>
          ))}
        </ol>
      </Exhibit>
    </div>
  );
}
