import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDateTime, todayIn } from "@/lib/dates";
import type { RecommendationPage } from "@/lib/domain/discovery";
import { MARKETS, type Market } from "@/lib/domain/mobility";
import { missingForDiscovery } from "@/lib/profile/suggestions";
import { cn, plural } from "@/lib/utils";
import { JobTabs } from "../job-tabs";
import { excerptJobs } from "../posting";
import { SelectionBar } from "../selection";
import { Filters } from "./filters";
import { RefreshButton } from "./refresh-button";
import { RoleGroup } from "./role-list";
import { listRecommendations, nextRefreshAt, PAGE_SIZE } from "./source";
import { AddOwn, SourcesPanel } from "./sources-panel";
import { discoverHref, discoverTitle, GROUP_KEYS, isFiltered, noneAnswered, pageRange, readDiscoverFilters, type DiscoverFilters } from "./view";
import { WiderSearch } from "./wider-search";

export const metadata: Metadata = { title: "Discover jobs" };

const and = new Intl.ListFormat("en-GB");
const link = "font-semibold text-accent-strong underline";

export default async function DiscoverPage({ searchParams }: PageProps<"/jobs/discover">) {
  const user = await requireUser();
  const filters = readDiscoverFilters(await searchParams);
  const { timeZone, targetCountries } = user.profile;
  const ownCountries = !filters.everywhere && !filters.countries.length && targetCountries.length > 0;
  const [page, excerpts] = await Promise.all([listRecommendations(user, ownCountries ? { ...filters, countries: targetCountries } : filters), excerptJobs(user.id)]);
  const { items, counts, refreshedAt, sources } = page;
  const missing = missingForDiscovery(user.profile);
  const groups = GROUP_KEYS.filter((g) => counts[g] > 0 && (filters.group === "all" || filters.group === g));
  const nextRun = nextRefreshAt(refreshedAt);
  const now = new Date();
  const country = filters.countries.length === 1 ? filters.countries[0]! : null;
  const refresh = (
    <RefreshButton
      lastRun={refreshedAt && formatDateTime(refreshedAt, timeZone)}
      nextRun={nextRun && formatDateTime(nextRun, timeZone)}
      wait={nextRun ? Math.max(0, nextRun.getTime() - now.getTime()) : 0}
    />
  );
  // The key starts it afresh for other words, so an answer never stands next to a search it is not about.
  const wider = <WiderSearch key={`${filters.q} ${country}`} role={filters.q} country={country} place={country && MARKETS[country as Market]} />;

  return (
    <>
      <JobTabs current="discover" />
      <PageHeader title={discoverTitle(page, filters, ownCountries)} />
      {items.length > 0 && noneAnswered(sources) && (
        <Notice tone="warning" title="None of the employers could be read at the last check">
          The roles below are from an earlier check and may have closed.
        </Notice>
      )}
      <SourcesPanel page={page} timeZone={timeZone} refresh={refreshedAt && refresh} />
      <Filters filters={filters} counts={counts} total={page.total} targets={targetCountries} hasGraduation={Boolean(user.profile.graduationMonth)} />
      {filters.q && wider}
      {missing.length > 0 && <Missing names={missing} className="max-sm:hidden" />}
      {items.length > 0 ? (
        <>
          {groups.map((group) => {
            const own = items.filter((i) => i.group === group);
            return (
              <RoleGroup
                key={group}
                group={group}
                items={own}
                count={counts[group]}
                all={filters.group === "all" && own.length < counts[group] ? discoverHref(filters, { group }) : null}
                alone={own.length === items.length}
                today={todayIn(timeZone, now)}
                timeZone={timeZone}
                excerpts={excerpts}
                order={filters.sort === "newest" ? "newest first" : "best fit first"}
              />
            );
          })}
          {filters.group !== "all" && <Pages filters={filters} shown={items.length} total={page.total} />}
        </>
      ) : (
        <Empty page={page} filters={filters} refresh={refresh} />
      )}
      {!filters.q && wider}
      {/* On a phone the roles come first. */}
      {missing.length > 0 && <Missing names={missing} className="sm:hidden" />}
      <SelectionBar />
    </>
  );
}

function Missing({ names, className }: { names: string[]; className: string }) {
  return (
    <p className={cn("text-sm text-text-muted", className)}>
      Your {and.format(names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more answers`] : names)} {names.length === 1 && !names[0]!.endsWith("s") ? "is" : "are"} not set, so the order is less useful and more roles stay under “Not verified”.{" "}
      <Link href="/settings#goals" className={link}>
        Complete your profile
      </Link>
    </p>
  );
}

function Empty({ page, filters, refresh }: { page: RecommendationPage; filters: DiscoverFilters; refresh: React.ReactNode }) {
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
        <EmptyState title="The sources have not been read for the first time" action={<>{refresh}<AddOwn /></>}>
          Press “Check for new roles” to read them. You can also add a role you found yourself.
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
          Take a filter away, choose any country, or search wider when you have typed a role.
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
        title="The sources read so far have no role like this open now"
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

function Pages({ filters, shown, total }: { filters: DiscoverFilters; shown: number; total: number }) {
  const { from, to, pages } = pageRange({ page: filters.page, shown, total, size: PAGE_SIZE });
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-text-muted">{pages === 1 ? `${plural(total, "role")} shown` : `Roles ${from} to ${to} of ${total}, page ${filters.page} of ${pages}`}</p>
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
