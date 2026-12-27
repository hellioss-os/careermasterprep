import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { todayIn } from "@/lib/dates";
import { filterHref, JOB_STATUSES, listTitle, readFilters, SORTS } from "@/lib/jobs/list";
import { cn, plural } from "@/lib/utils";
import { listJobs, listJobSummaries } from "@/server/jobs/queries";
import { FilterForm } from "./filter-form";
import { JobList } from "./job-list";
import { JobTabs } from "./job-tabs";
import { excerptJobs } from "./posting";
import { SelectionBar } from "./selection";

export const metadata: Metadata = { title: "My jobs" };

const STATUS_LABELS = { saved: "Saved", applied: "In progress", dismissed: "Dismissed" };
/** After a number of jobs. Having an application does not mean it was sent. */
const COUNTED = { saved: "saved", applied: "with an application", dismissed: "dismissed" };
const EMPTY = {
  saved: { title: "No saved jobs", body: "Jobs you add appear here until you start an application or dismiss them." },
  applied: { title: "No jobs with an application yet", body: "Open a saved job and start an application. The job then moves here." },
  dismissed: { title: "No dismissed jobs", body: "Jobs you decide against are kept here, so you can bring them back." },
};

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const user = await requireUser();
  const filters = readFilters(await searchParams);
  const { timeZone } = user.profile;
  const today = todayIn(timeZone);
  const [rows, all, excerpts] = await Promise.all([listJobs(user.id, filters, today), listJobSummaries(user.id), excerptJobs(user.id)]);
  const add = (
    <Button asChild>
      <Link href="/jobs/new">Add a job</Link>
    </Button>
  );

  if (!all.length)
    return (
      <>
        <JobTabs current="mine" />
        <PageHeader title={listTitle(all, today)} />
        <Exhibit title="No jobs yet">
          <EmptyState
            title="Start with one job you are considering"
            action={
              <div className="flex flex-wrap gap-2">
                {add}
                <Button asChild variant="secondary">
                  <Link href="/jobs/discover">Discover jobs</Link>
                </Button>
              </div>
            }
          >
            Paste a link or the text of a posting. You get its stated requirements in one place, and a check against the career facts you confirmed.
          </EmptyState>
        </Exhibit>
      </>
    );

  return (
    <>
      <JobTabs current="mine" />
      <PageHeader title={listTitle(all, today)} actions={add} />
      <div className="flex flex-col gap-4">
        <nav aria-label="Job status" className="flex gap-1 border-b border-border">
          {JOB_STATUSES.map((status) => (
            <Link
              key={status}
              href={filterHref(filters, { status })}
              aria-current={status === filters.status ? "page" : undefined}
              className={cn(
                "-mb-px flex min-h-11 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-semibold text-text-muted hover:text-text",
                status === filters.status && "border-accent text-accent-strong hover:text-accent-strong",
              )}
            >
              {STATUS_LABELS[status]}
              <span className="font-normal tabular-nums">{all.filter((j) => j.status === status).length}</span>
            </Link>
          ))}
        </nav>
        <FilterForm key={`${filters.status} ${filters.q} ${filters.sort}`} filters={filters} />
        <JobList
          rows={rows}
          excerpts={excerpts}
          today={today}
          timeZone={timeZone}
          title={filters.q ? `${plural(rows.length, "result")} for “${filters.q}”` : `${plural(rows.length, "job")} ${COUNTED[filters.status]}`}
          source={`jobs you added, in this order: ${SORTS[filters.sort].toLowerCase()}`}
          empty={
            filters.q ? (
              <EmptyState
                title="Nothing matches this search"
                action={
                  <Button asChild variant="secondary">
                    <Link href={filterHref(filters, { q: "" })}>Clear search</Link>
                  </Button>
                }
              >
                The search looks at the title, company and location of jobs {COUNTED[filters.status]}.
              </EmptyState>
            ) : (
              <EmptyState title={EMPTY[filters.status].title}>{EMPTY[filters.status].body}</EmptyState>
            )
          }
        />
        <SelectionBar />
      </div>
    </>
  );
}
