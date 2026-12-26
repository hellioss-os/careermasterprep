import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EngineBadge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDate, todayIn } from "@/lib/dates";
import { ACTIVE_STAGES } from "@/lib/domain/stages";
import { countStages, sourceLine } from "@/lib/tracker/list";
import { stageLabel } from "@/lib/tracker/stages";
import { dashboardTitle, whatIsNext, type NextItem } from "@/lib/tracker/next";
import { getDashboard } from "@/server/applications/queries";
import { DueBadge } from "../applications/due-badge";

export const metadata: Metadata = { title: "Home" };

const SHOWN = 8;
const rowLink = "-my-2 flex min-h-11 items-center font-semibold text-accent-strong hover:underline lg:my-0 lg:min-h-0";

export default async function DashboardPage() {
  const user = await requireUser();
  const data = await getDashboard(user.id);
  const today = todayIn(user.profile.timeZone);
  const items = whatIsNext(data.applications, data.suggestions, today, data);
  const isNew = data.applications.length === 0 && data.batches.length === 0;

  return (
    <div className="flex flex-col gap-6 wrap-anywhere">
      <PageHeader
        title={dashboardTitle(data.applications, items, today)}
        lead={isNew ? "Once you add it, this page shows your deadlines and what to do next." : undefined}
        actions={
          isNew ? undefined : (
            <Button asChild>
              <Link href="/applications/new">Add application</Link>
            </Button>
          )
        }
      />
      {!user.profile.onboardedAt && (
        <Notice title="Tell us what you are looking for">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p>Your target roles, places and graduation date let us check jobs against your situation.</p>
            <Link href="/onboarding" className="flex min-h-11 items-center font-semibold text-accent-strong underline lg:min-h-0">
              Set your preferences
            </Link>
          </div>
        </Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          {isNew ? <FirstSteps hasJob={data.hasJob} hasDocument={data.hasDocument} /> : <WhatIsNext items={items} today={today} source={data.batches.length ? `${sourceLine(data.applications)}, and jobs you chose to prepare` : sourceLine(data.applications)} />}
          {(!isNew || data.savedJobs.length > 0) && <SavedJobs jobs={data.savedJobs} today={today} />}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {!isNew && <Pipeline applications={data.applications} saved={data.savedCount} />}
          <Practice sessions={data.sessions} timeZone={user.profile.timeZone} />
        </div>
      </div>
    </div>
  );
}

function FirstSteps({ hasJob, hasDocument }: { hasJob: boolean; hasDocument: boolean }) {
  const steps = [
    { done: hasJob, href: "/jobs/new", title: "Add a job", body: "Paste a link or the text of a job post. We pull out the dates and requirements it states." },
    { done: false, href: "/applications/new", title: "Add an application", body: "Already applied somewhere? Log it with its stage and next step." },
    { done: hasDocument, href: "/cv", title: "Upload your CV", body: "Turn it into career facts you confirm, then tailor a version for each role." },
  ];
  return (
    <Exhibit title="Three ways to start" flush>
      <ol className="divide-y divide-border border-t border-border">
        {steps.map(({ done, href, title, body }) => (
          <li key={href} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
            <div className="flex flex-col gap-1">
              <h3 className="font-semibold">{title}</h3>
              <p className="max-w-prose text-sm text-text-muted">{body}</p>
            </div>
            {done ? (
              <Badge tone="success" className="self-start sm:self-center">
                Done
              </Badge>
            ) : (
              <Button variant={steps.find((s) => !s.done)?.href === href ? "primary" : "secondary"} asChild>
                <Link href={href}>{title}</Link>
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Exhibit>
  );
}

function WhatIsNext({ items, today, source }: { items: NextItem[]; today: string; source: string }) {
  return (
    <Exhibit title="What to do next" source={source} flush>
      {items.length === 0 ? (
        <div className="px-4 lg:px-6">
          <EmptyState
            title="Nothing is planned"
            action={
              <Button variant="secondary" asChild>
                <Link href="/applications">Open your applications</Link>
              </Button>
            }
          >
            Add a deadline or a next action to an application and it appears here, soonest first.
          </EmptyState>
        </div>
      ) : (
        <ol className="divide-y divide-border border-t border-border">
          {items.slice(0, SHOWN).map((item) => (
            <li key={item.key} className="flex flex-col items-start gap-1 px-4 py-3 text-sm sm:flex-row sm:justify-between sm:gap-4 lg:px-6">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link href={item.href} className={rowLink}>
                  {item.title}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-text-muted">
                  {item.kind === "action" ? `${item.roleTitle}, ${item.company}` : item.roleTitle || "Prepared together in one batch"}
                  {item.isSample && <SampleBadge />}
                </span>
              </div>
              <span className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                {item.kind === "suggestion" ? (
                  <>
                    <Badge tone="warning">Needs your answer</Badge>
                    <EngineBadge engine="rules" />
                  </>
                ) : item.kind === "review" || item.kind === "resume" ? (
                  <Badge tone="warning">{item.kind === "review" ? "Needs your review" : "Paused"}</Badge>
                ) : item.kind === "send" ? (
                  <>
                    <Badge tone="warning">Not sent yet</Badge>
                    {item.date && <DueBadge day={item.date} today={today} />}
                  </>
                ) : item.date ? (
                  <DueBadge day={item.date} today={today} />
                ) : (
                  <span className="text-text-muted">No date set</span>
                )}
              </span>
            </li>
          ))}
          {items.length > SHOWN && (
            <li className="px-4 py-3 text-sm lg:px-6">
              <Link href="/applications" className={rowLink}>
                See {items.length - SHOWN} more in applications
              </Link>
            </li>
          )}
        </ol>
      )}
    </Exhibit>
  );
}

function Pipeline({ applications, saved }: { applications: Parameters<typeof countStages>[0] & Parameters<typeof sourceLine>[0]; saved: number }) {
  const counts = countStages(applications);
  const steps = [{ label: "Saved jobs", count: saved, href: "/jobs" }, ...ACTIVE_STAGES.map((s) => ({ label: stageLabel(s), count: counts[s], href: `/applications?stage=${s}` }))];
  const most = Math.max(1, ...steps.map((s) => s.count));
  return (
    <Exhibit title="From saved to offer" source={`${sourceLine(applications)}, and your saved jobs`}>
      <ul className="flex flex-col">
        {steps.map(({ label, count, href }) => (
          <li key={href}>
            <Link href={href} className="grid min-h-11 grid-cols-[8.5rem_1fr_1.5rem] items-center gap-3 rounded-sm text-sm hover:bg-bg">
              <span>{label}</span>
              <span className="h-6 rounded-sm bg-accent" style={{ width: `${(count / most) * 100}%` }} aria-hidden />
              <span className="text-right font-semibold tabular-nums">{count}</span>
            </Link>
          </li>
        ))}
      </ul>
      {counts.closed > 0 && (
        <Link href="/applications?stage=closed" className={`${rowLink} mt-0 text-sm lg:mt-2`}>
          {counts.closed} closed
        </Link>
      )}
    </Exhibit>
  );
}

function SavedJobs({ jobs, today }: { jobs: Awaited<ReturnType<typeof getDashboard>>["savedJobs"]; today: string }) {
  return (
    <Exhibit title="Saved jobs you have not applied for" source={jobs.length ? "the latest jobs you saved" : undefined} flush>
      {jobs.length === 0 ? (
        <div className="px-4 lg:px-6">
          <EmptyState
            title="No saved jobs waiting"
            action={
              <Button variant="secondary" asChild>
                <Link href="/jobs/new">Add a job</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {jobs.map((job) => (
            <li key={job.id} className="flex flex-col items-start gap-1 px-4 py-3 text-sm sm:flex-row sm:justify-between sm:gap-4 lg:px-6">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link href={`/jobs/${job.id}`} className={rowLink}>
                  {job.title ?? "Title not stated"}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-text-muted">
                  {[job.company ?? "Company not stated", job.location].filter(Boolean).join(", ")}
                  {job.isSample && <SampleBadge />}
                </span>
              </div>
              {job.deadline ? <DueBadge day={job.deadline} today={today} /> : <span className="shrink-0 text-text-muted">Deadline not stated</span>}
            </li>
          ))}
        </ul>
      )}
    </Exhibit>
  );
}

function Practice({ sessions, timeZone }: { sessions: Awaited<ReturnType<typeof getDashboard>>["sessions"]; timeZone: string }) {
  if (sessions.length === 0) {
    return (
      <Exhibit title="Interview practice">
        <EmptyState
          title="Try your first practice interview"
          action={
            <Button variant="secondary" asChild>
              <Link href="/interview">Choose a practice</Link>
            </Button>
          }
        >
          Work through a profitability case or a behavioural interview. Feedback quotes your own answers.
        </EmptyState>
      </Exhibit>
    );
  }
  return (
    <Exhibit title="Latest interview practice" source="your last practice sessions, up to three" flush>
      <ul className="divide-y divide-border border-t border-border">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-col items-start gap-1 px-4 py-3 text-sm lg:px-6">
            <Link href={`/interview/${s.id}`} className={rowLink}>
              {s.kind === "case" ? "Case interview" : "Behavioural interview"}
            </Link>
            {s.company && s.applicationId && (
              <Link href={`/applications/${s.applicationId}`} className="flex min-h-11 items-center underline lg:min-h-0">
                For your {s.company} application
              </Link>
            )}
            <p className="text-text-muted">
              {s.overall !== null && s.scores
                ? `${s.overall.toFixed(1)} out of 5, across ${s.scores.length} ${s.scores.length === 1 ? "criterion" : "criteria"} in this one session`
                : s.status === "active"
                  ? "Not finished. Open it to continue."
                  : "Finished, no feedback yet"}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-text-muted">
              {formatDate(todayIn(timeZone, s.completedAt ?? s.createdAt))}
              {s.engine && <EngineBadge engine={s.engine} model={s.model} />}
            </div>
          </li>
        ))}
      </ul>
    </Exhibit>
  );
}
