import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDate, todayIn } from "@/lib/dates";
import { ACTIVE_STAGES, isClosed, STAGE_LABELS, STAGE_TONES } from "@/lib/domain/stages";
import { countStages, listHref, listTitle, parseListState, selectApplications, sourceLine, type ListedApplication, type ListState, type StageFilter } from "@/lib/tracker/list";
import { openActionDate, openDeadline } from "@/lib/tracker/next";
import { cn } from "@/lib/utils";
import { listApplications } from "@/server/applications/queries";
import { DueBadge } from "./due-badge";

export const metadata: Metadata = { title: "Applications" };

const FILTER_LABELS = { active: "Active", ...STAGE_LABELS, closed: "Closed", all: "All" } satisfies Record<StageFilter, string>;
const FILTERS: StageFilter[] = ["active", ...ACTIVE_STAGES, "closed", "all"];

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const [params, applications] = await Promise.all([searchParams, listApplications(user.id)]);
  const state = parseListState(params);
  const today = todayIn(user.profile.timeZone);
  const shown = selectApplications(applications, state);

  return (
    <>
      <PageHeader
        title={listTitle(applications, today)}
        actions={
          <Button asChild>
            <Link href="/applications/new">Add application</Link>
          </Button>
        }
      />
      {applications.length === 0 ? (
        <Exhibit title="No applications yet">
          <EmptyState
            title="One place for every role you apply to"
            action={
              <Button variant="secondary" asChild>
                <Link href="/jobs/new">Start from a job post</Link>
              </Button>
            }
          >
            Add a role you are preparing or have already applied for. You will see its stage, next deadline and full history here.
          </EmptyState>
        </Exhibit>
      ) : (
        <>
          <StageSummary applications={applications} state={state} />
          <Exhibit title={state.q ? `Results for “${state.q}”` : resultHeading(state.stage)} source={sourceLine(shown.length ? shown : applications)} flush className="wrap-anywhere" actions={<SortLinks state={state} />}>
            <Form action="/applications" role="search" className="flex gap-2 px-4 pb-4 lg:px-6">
              {state.stage !== "active" && <input type="hidden" name="stage" value={state.stage} />}
              {state.sort !== "due" && <input type="hidden" name="sort" value={state.sort} />}
              <Input key={state.q} type="search" name="q" defaultValue={state.q} aria-label="Search by company or role" placeholder="Company or role" maxLength={100} className="max-w-sm min-w-0" />
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </Form>
            {shown.length === 0 ? <NothingFound state={state} /> : <Rows applications={shown} today={today} />}
          </Exhibit>
        </>
      )}
    </>
  );
}

const resultHeading = (stage: StageFilter) =>
  stage === "all" ? "All applications" : stage === "active" || stage === "closed" ? `${FILTER_LABELS[stage]} applications` : `At ${STAGE_LABELS[stage]}`;

function StageSummary({ applications, state }: { applications: ListedApplication[]; state: ListState }) {
  const counts = countStages(applications);
  // Accepted, rejected and withdrawn are reached by link only. Mark their group as the current one.
  const current = FILTERS.includes(state.stage) ? state.stage : "closed";
  return (
    <nav aria-label="Filter by stage">
      <ul className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-8">
        {FILTERS.map((filter) => (
          <li key={filter}>
            <Link
              href={listHref({ ...state, stage: filter })}
              aria-current={filter === current ? "true" : undefined}
              className={cn(
                "flex h-full flex-col-reverse border-b-2 px-2 py-2 -outline-offset-2 sm:px-3",
                filter === current ? "border-accent bg-accent-soft text-accent-strong" : "border-transparent bg-surface hover:bg-bg",
              )}
            >
              <span className={cn("text-xs", filter === current ? "font-semibold" : "text-text-muted")}>{FILTER_LABELS[filter]}</span>
              <span className="text-lg font-semibold tabular-nums">{counts[filter]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SortLinks({ state }: { state: ListState }) {
  const link = (sort: ListState["sort"], label: string) => (
    <Link
      href={listHref({ ...state, sort })}
      aria-current={state.sort === sort ? "true" : undefined}
      className={cn("flex min-h-11 items-center rounded-md px-2 text-sm lg:min-h-8", state.sort === sort ? "font-semibold text-accent-strong" : "text-text-muted hover:bg-bg")}
    >
      {label}
    </Link>
  );
  return (
    <div className="flex items-center gap-1 text-sm">
      <span className="text-text-muted">Sort by</span>
      {link("due", "Next date")}
      {link("recent", "Latest change")}
    </div>
  );
}

function NothingFound({ state }: { state: ListState }) {
  const elsewhere = state.stage !== "all";
  return (
    <div className="border-t border-border px-4 lg:px-6">
      <EmptyState
        title={state.q ? `No match for “${state.q}”${elsewhere ? ` in ${FILTER_LABELS[state.stage].toLowerCase()}` : ""}` : "No applications here"}
        action={
          <Button variant="secondary" asChild>
            <Link href={listHref({ ...state, stage: "all", q: elsewhere ? state.q : "" })}>{elsewhere && state.q ? "Search all applications" : "Show all applications"}</Link>
          </Button>
        }
      >
        {state.q ? "Search looks at the company and the role." : "Applications appear here when they reach this stage."}
      </EmptyState>
    </div>
  );
}

function Rows({ applications, today }: { applications: ListedApplication[]; today: string }) {
  const stageBadge = (a: ListedApplication) => <Badge tone={STAGE_TONES[a.stage]}>{STAGE_LABELS[a.stage]}</Badge>;
  return (
    <>
      <ul className="divide-y divide-border border-t border-border xl:hidden">
        {applications.map((a) => {
          const deadline = openDeadline(a);
          const actionDate = openActionDate(a);
          return (
            <li key={a.id}>
              <Link href={`/applications/${a.id}`} className="flex flex-col gap-1.5 px-4 py-3 -outline-offset-2 hover:bg-bg lg:px-6">
                <span className="flex items-start justify-between gap-3">
                  <span className="font-semibold">{a.roleTitle}</span>
                  {stageBadge(a)}
                </span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-muted">
                  {a.location ? `${a.company}, ${a.location}` : a.company}
                  {a.isSample && <SampleBadge />}
                </span>
                {a.nextAction && !isClosed(a.stage) && (
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                    {a.nextAction}
                    {actionDate && <DueBadge day={actionDate} today={today} />}
                  </span>
                )}
                {deadline && (
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                    Application deadline
                    <DueBadge day={deadline} today={today} />
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <table className="hidden w-full table-fixed text-left text-sm xl:table">
        <thead className="border-y border-border bg-bg text-xs text-text-muted">
          <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-semibold [&>th:first-child]:pl-6 [&>th:last-child]:pr-6">
            <th className="w-1/4">Role</th>
            <th>Company</th>
            <th>Location</th>
            <th className="w-28">Stage</th>
            <th className="w-1/4">Next action</th>
            <th className="w-36">Deadline</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {applications.map((a) => {
            const deadline = openDeadline(a);
            const actionDate = openActionDate(a);
            return (
              <tr key={a.id} className="align-top hover:bg-bg [&>td]:px-3 [&>td]:py-3 [&>td:first-child]:pl-6 [&>td:last-child]:pr-6">
                <td>
                  <span className="flex flex-col items-start gap-1">
                    <Link href={`/applications/${a.id}`} className="font-semibold text-accent-strong hover:underline">
                      {a.roleTitle}
                    </Link>
                    {a.isSample && <SampleBadge />}
                  </span>
                </td>
                <td>{a.company}</td>
                <td className={a.location ? undefined : "text-text-muted"}>{a.location || "Not stated"}</td>
                <td>{stageBadge(a)}</td>
                <td>
                  {a.nextAction && !isClosed(a.stage) ? (
                    <span className="flex flex-col items-start gap-1">
                      {a.nextAction}
                      {actionDate && <DueBadge day={actionDate} today={today} />}
                    </span>
                  ) : (
                    <span className="text-text-muted">{isClosed(a.stage) ? "Closed" : "None set"}</span>
                  )}
                </td>
                <td>
                  {deadline ? (
                    <DueBadge day={deadline} today={today} />
                  ) : (
                    <span className="text-text-muted">{a.deadline ? formatDate(a.deadline) : "Not stated"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
