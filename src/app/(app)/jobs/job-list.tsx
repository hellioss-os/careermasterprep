"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { daysBetween, formatDate, relativeDay, todayIn } from "@/lib/dates";
import { jobName, type JobRow } from "@/lib/jobs/list";
import { cn } from "@/lib/utils";
import { dismiss, restore } from "@/server/jobs/actions";
import type { ExcerptFrom } from "@/lib/jobs/excerpt";
import { FitSummary } from "./fit-badge";
import { SelectBox, useSelection } from "./selection";

const COLUMNS = "lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)_minmax(0,1.2fr)_5.5rem_5.5rem_6rem_9rem_4rem]";

function Cell({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0 text-sm", className)}>
      <span className="block text-xs text-text-muted lg:sr-only">{label}</span>
      <div className="break-words">{children}</div>
    </div>
  );
}
const NotStated = () => <span className="text-text-muted">Not stated</span>;

const SOURCES = { url: "Link", text: "Pasted text", manual: "By hand" };

export function JobList({ rows, excerpts, today, timeZone, title, source, empty }: { rows: JobRow[]; /** Jobs that hold only a search excerpt. */ excerpts: ReadonlyMap<string, ExcerptFrom>; today: string; timeZone: string; title: string; source: string; empty: React.ReactNode }) {
  const [last, setLast] = useState<{ id: string; name: string } | null>(null);
  const undo = useAction(restore, () => setLast(null));

  return (
    <>
      {last && (
        <Notice className="flex flex-wrap items-center justify-between gap-2 py-1">
          <span className="min-w-0 break-words">Dismissed {last.name}.</span>
          <Button variant="ghost" size="sm" pending={undo.pending} onClick={() => undo.run({ id: last.id })}>
            Undo
          </Button>
          {undo.error && <span className="w-full text-danger">{undo.error}</span>}
        </Notice>
      )}
      <Exhibit title={title} source={rows.length ? source : undefined} flush={rows.length > 0}>
        {rows.length === 0 ? (
          empty
        ) : (
          <>
            <div aria-hidden className={cn("hidden gap-3 border-b border-border pt-1 pr-6 pl-14 pb-2 text-xs font-semibold text-text-muted lg:grid", COLUMNS)}>
              {["Job", "Location", "Source", "Posted", "Added", "Deadline", "Fit"].map((name) => (
                <span key={name}>{name}</span>
              ))}
            </div>
            <ul className="divide-y divide-border [&_a]:scroll-mb-40 [&_button]:scroll-mb-40 [&_input]:scroll-mb-40">
              {rows.map((job) => (
                <Row key={job.id} job={job} excerpt={excerpts.get(job.id) ?? null} today={today} timeZone={timeZone} onDismiss={() => setLast({ id: job.id, name: jobName(job) })} onRestore={() => setLast((l) => (l?.id === job.id ? null : l))} />
              ))}
            </ul>
          </>
        )}
      </Exhibit>
    </>
  );
}

function Row({ job, excerpt, today, timeZone, onDismiss, onRestore }: { job: JobRow; excerpt: ExcerptFrom | null; today: string; timeZone: string; onDismiss: () => void; onRestore: () => void }) {
  const { remove } = useSelection();
  const item = { kind: "job" as const, id: job.id, name: jobName(job), excerpt };
  const dismissing = useAction(dismiss, () => {
    remove(item);
    onDismiss();
  });
  const restoring = useAction(restore, onRestore);
  const error = dismissing.error ?? restoring.error;
  const left = job.deadline ? daysBetween(today, job.deadline) : null;
  const { name } = item;
  return (
    <li className="flex gap-3 px-4 py-3 lg:px-6">
      {job.status === "dismissed" ? <span aria-hidden className="hidden w-5 shrink-0 lg:block" /> : <SelectBox item={item} />}
      <div className={cn("grid min-w-0 flex-1 grid-cols-2 items-start gap-x-4 gap-y-2 lg:gap-3", COLUMNS)}>
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <Link href={`/jobs/${job.id}`} className="block py-1 text-base font-semibold break-words text-accent-strong hover:underline lg:py-0 lg:text-sm">
            {job.title ?? "Title not stated"}
          </Link>
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <span className={cn("min-w-0 break-words", !job.company && "text-text-muted")}>{job.company ?? "Company not stated"}</span>
            {job.isSample && <SampleBadge />}
            {excerpt && <Badge tone="warning">Excerpt only</Badge>}
          </span>
        </div>
        <Cell label="Location">{job.location ?? <NotStated />}</Cell>
        <Cell label="Source">
          {SOURCES[job.source]}
          {job.host && <span className="block text-xs text-text-muted">{job.host}</span>}
        </Cell>
        <Cell label="Posted">{job.postedOn ? formatDate(job.postedOn) : <NotStated />}</Cell>
        <Cell label="Added">{formatDate(todayIn(timeZone, job.createdAt))}</Cell>
        <Cell label="Deadline">
          {job.deadline ? (
            <>
              {formatDate(job.deadline)}
              {left !== null && left <= 7 && <span className={cn("block text-xs", left < 0 ? "text-text-muted" : "font-semibold text-warning")}>{left < 0 ? "Closed" : `Closes ${relativeDay(job.deadline, today)}`}</span>}
            </>
          ) : (
            <NotStated />
          )}
        </Cell>
        <Cell label="Fit">
          <FitSummary fit={job.fit} />
        </Cell>
        <div className="col-span-2 -mx-3 -mb-2 lg:col-span-1 lg:-mt-1.5 lg:mb-0 lg:justify-self-end">
          {job.status === "saved" && (
            <Button variant="ghost" size="sm" pending={dismissing.pending} aria-label={`Dismiss ${name}`} onClick={() => dismissing.run({ id: job.id })}>
              Dismiss
            </Button>
          )}
          {job.status === "dismissed" && (
            <Button variant="ghost" size="sm" pending={restoring.pending} aria-label={`Restore ${name}`} onClick={() => restoring.run({ id: job.id })}>
              Restore
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="col-span-full text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}
