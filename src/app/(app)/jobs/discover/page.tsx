import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDateTime, todayIn } from "@/lib/dates";
import type { RecommendationPage } from "@/lib/domain/discovery";
import { missingForDiscovery } from "@/lib/profile/suggestions";
import { plural } from "@/lib/utils";
import { JobTabs } from "../job-tabs";
import { SelectionBar } from "../selection";
import { DiscoverFilters } from "./filter-form";
import { RefreshButton } from "./refresh-button";
import { OtherGroups, RoleGroup } from "./role-list";
import { listRecommendations, nextRefreshAt, PAGE_SIZE } from "./source";
import { AddOwn, SourcesPanel } from "./sources-panel";
import { discoverHref, discoverTitle, GROUP_KEYS, isFiltered, noneAnswered, pageRange, readDiscoverFilters, type DiscoverFilters as DiscoverFiltersValue } from "./view";

export const metadata: Metadata = { title: "Discover jobs" };

const and = new Intl.ListFormat("en-GB");
const link = "font-semibold text-accent-strong underline";

export default async function DiscoverPage({ searchParams }: PageProps<"/jobs/discover">) {
  const user = await requireUser();
  const filters = readDiscoverFilters(await searchParams);
  const { timeZone, targetCountries } = user.profile;
  const ownCountries = !filters.everywhere && !filters.countries.length && targetCountries.length > 0;
  const page = await listRecommendations(user, ownCountries ? { ...filters, countries: targetCountries } : filters);
  const { items, counts, refreshedAt, sources } = page;
  const missing = missingForDiscovery(user.profile);
  const groups = GROUP_KEYS.filter((g) => counts[g] > 0 && (filters.group === "all" || filters.group === g));
  const here = groups.filter((g) => items.some((i) => i.group === g));
  const elsewhere = groups.filter((g) => !here.includes(g));
  const nextRun = nextRefreshAt(refreshedAt);
  const now = new Date();

  return (
    <>
      <JobTabs current="discover" />
      <PageHeader
        title={discoverTitle(page, filters, ownCountries)}
        lead="Open roles from public job feeds. Each one links to the original posting."
        actions={
          <RefreshButton
            lastRun={refreshedAt && formatDateTime(refreshedAt, timeZone)}
            nextRun={nextRun && formatDateTime(nextRun, timeZone)}
            wait={nextRun ? Math.max(0, nextRun.getTime() - now.getTime()) : 0}
          />
        }
      />
      {missing.length > 0 && (
        <Notice title={`Your ${and.format(missing)} ${missing.length === 1 && !missing[0]!.endsWith("s") ? "is" : "are"} not set`}>
          Without {missing.length === 1 ? "this" : "these"}, the order is less useful and more roles stay under “Not verified”.{" "}
          <Link href="/settings#goals" className={link}>
            Complete your profile
          </Link>
        </Notice>
      )}
      <SourceTrouble sources={sources} hasItems={items.length > 0} />
      {(refreshedAt || page.total > 0) && <DiscoverFilters filters={filters} counts={counts} targets={targetCountries} />}
      {items.length > 0 ? (
        <>
          {here.map((group) => {
            const own = items.filter((i) => i.group === group);
            return <RoleGroup key={group} group={group} items={own} count={counts[group]} alone={own.length === items.length} today={todayIn(timeZone, now)} timeZone={timeZone} />;
          })}
          {elsewhere.length > 0 && <OtherGroups groups={elsewhere} counts={counts} filters={filters} />}
          <Pages filters={filters} shown={items.length} total={page.total} />
        </>
      ) : (
        <Empty page={page} filters={filters} />
      )}
      <SelectionBar />
      <SourcesPanel sources={sources} timeZone={timeZone} />
    </>
  );
}

function SourceTrouble({ sources, hasItems }: { sources: RecommendationPage["sources"]; hasItems: boolean }) {
  const read = sources.filter((s) => s.checkedAt);
  const failed = read.filter((s) => !s.ok).length;
  if (!failed) return null;
  const all = failed === read.length;
  return (
    <Notice tone="warning" title={all ? "None of the sources could be read at the last check" : `${failed} of ${read.length} sources could not be read at the last check`}>
      {all ? (hasItems ? "The roles below are from an earlier check and may have closed." : "This says nothing about whether there are open roles. Try again later.") : "Roles from them may be missing or out of date."}{" "}
      <a href="#sources" className={link}>
        See which and why
      </a>
    </Notice>
  );
}

function Empty({ page, filters }: { page: RecommendationPage; filters: DiscoverFiltersValue }) {
  if (page.total > 0)
    return (
      <Exhibit title="Nothing on this page">
        <EmptyState
          title="The list is shorter than this page number"
          action={
            <Button asChild variant="secondary">
              <Link href={discoverHref(filters, { page: 1 })}>Go to the first page</Link>
            </Button>
          }
        />
      </Exhibit>
    );
  if (!page.refreshedAt)
    return (
      <Exhibit title="No vacancies yet">
        <EmptyState title="The sources have not been read for the first time" action={<AddOwn />}>
          Press “Check for new roles” above to read them. You can also add a role you found yourself.
        </EmptyState>
      </Exhibit>
    );
  if (isFiltered(filters))
    return (
      <Exhibit title="No results">
        <EmptyState
          title="Nothing matches these filters"
          action={
            <Button asChild variant="secondary">
              <Link href="/jobs/discover">Clear all filters</Link>
            </Button>
          }
        >
          Try another country, all countries, or a longer period.
        </EmptyState>
      </Exhibit>
    );
  if (noneAnswered(page.sources))
    return (
      <Exhibit title="No results">
        <EmptyState title="There is nothing to show until a source can be read" action={<AddOwn />}>
          You can add a role you found yourself in the meantime.
        </EmptyState>
      </Exhibit>
    );
  return (
    <Exhibit title="No results">
      <EmptyState
        title="The employers we read have no role like this open now"
        action={
          <Button asChild variant="secondary">
            <Link href="/settings#goals">Change your goals</Link>
          </Button>
        }
      >
        Wider goals can help, such as more kinds of role or more countries. Roles you dismissed are not shown again.
      </EmptyState>
    </Exhibit>
  );
}

function Pages({ filters, shown, total }: { filters: DiscoverFiltersValue; shown: number; total: number }) {
  const { from, to, pages } = pageRange({ page: filters.page, shown, total, size: PAGE_SIZE });
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-text-muted">{pages === 1 ? `All ${plural(total, "role")} shown` : `Roles ${from} to ${to} of ${total}, page ${filters.page} of ${pages}`}</p>
      {pages > 1 && (
        <div className="flex gap-2">
          {filters.page > 1 && (
            <Button asChild variant="secondary">
              <Link href={discoverHref(filters, { page: filters.page - 1 })}>Previous page</Link>
            </Button>
          )}
          {filters.page < pages && (
            <Button asChild variant="secondary">
              <Link href={discoverHref(filters, { page: filters.page + 1 })}>Next page</Link>
            </Button>
          )}
        </div>
      )}
    </nav>
  );
}
