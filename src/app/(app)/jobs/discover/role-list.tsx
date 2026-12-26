import Link from "next/link";
import { EngineBadge } from "@/components/ui/badge";
import { Exhibit } from "@/components/ui/page";
import { daysBetween, formatDate, relativeDay, todayIn } from "@/lib/dates";
import type { Recommendation, RecommendationGroup, RecommendationPage } from "@/lib/domain/discovery";
import { countryName } from "@/lib/profile/countries";
import { cn, plural } from "@/lib/utils";
import { SponsorshipBadge, SponsorshipEvidence } from "../evidence";
import { RoleRow } from "./role-row";
import { discoverHref, GROUPS, webLink, type DiscoverFilters } from "./view";

const COLUMNS = "lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.5fr)_6rem_6rem_9.5rem_5.5rem]";
const HEADINGS = ["Role", "Place and country", "Posted", "Checked", "Sponsorship", "Relevance"];

function Cell({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0 text-sm break-words", className)}>
      <span className="block text-xs text-text-muted lg:sr-only">{label}</span>
      {children}
    </div>
  );
}

function Role({ item, today, timeZone }: { item: Recommendation; today: string; timeZone: string }) {
  const { posting, reasons, sponsorship, relevance, relevanceReasons } = item;
  const excluded = item.group === "excluded";
  const place = posting.location;
  const countries = posting.countries.map(countryName).filter((name) => !place?.toLowerCase().includes(name.toLowerCase()));
  // The reasons of an exclusion normally quote the vacancy. The evidence steps in when they do not.
  const quote = excluded && !reasons.some((r) => /[“"]/.test(r)) ? sponsorship.evidence.find((e) => e.excerpt)?.excerpt : undefined;
  return (
    <RoleRow
      id={posting.id}
      name={`${posting.title} at ${posting.company}`}
      link={webLink(posting.url)}
      savedJobId={item.savedJobId}
      selectable={!excluded}
      details={
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="flex min-w-0 flex-col gap-2">
            <h4 className="text-sm font-semibold">Sponsorship</h4>
            <SponsorshipEvidence sponsorship={sponsorship} />
          </section>
          <div className="flex min-w-0 flex-col gap-5">
            <Reasons title={`Why it is under “${GROUPS[item.group].label}”`} reasons={reasons} />
            {relevance === null ? (
              <Reasons title="Why there is no relevance score" reasons={["Relevance compares a role with your goals, and you have not set any."]} />
            ) : (
              <Reasons title={`Why relevance is ${relevance} out of 100`} reasons={relevanceReasons} note="Fixed rules compare the title, place and stated experience with your goals. It is not your chance of an offer." />
            )}
          </div>
        </div>
      }
    >
      <div className={cn("grid grid-cols-2 gap-x-4 gap-y-2 lg:gap-3", COLUMNS)}>
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <h3 className="text-base font-semibold break-words lg:text-sm">{posting.title}</h3>
          <p className="text-sm break-words">{posting.company}</p>
        </div>
        <Cell label="Place and country" className="col-span-2 lg:col-span-1">
          {place ?? <span className="text-text-muted">Place not stated</span>}
          {(countries.length > 0 || !posting.countries.length) && <span className="block text-xs text-text-muted">{countries.join(", ") || "Country not stated"}</span>}
        </Cell>
        <Cell label="Posted">
          {posting.postedOn ? formatDate(posting.postedOn) : <span className="text-text-muted">Date not given</span>}
          {posting.postedOn && daysBetween(posting.postedOn, today) > 365 && <span className="block text-xs font-semibold text-warning">Over a year ago</span>}
        </Cell>
        <Cell label="Checked">
          <span className="first-letter:uppercase inline-block">{relativeDay(todayIn(timeZone, posting.lastSeenAt), today)}</span>
        </Cell>
        <Cell label="Sponsorship">
          <SponsorshipBadge status={sponsorship.status} />
        </Cell>
        <Cell label="Relevance">{relevance === null ? <span className="text-text-muted">Not scored</span> : <span className="tabular-nums">{relevance} of 100</span>}</Cell>
      </div>
      {excluded && (
        <div className="flex max-w-prose flex-col gap-1.5 pt-1 text-sm">
          {reasons.map((reason) => (
            <p key={reason} className="break-words">
              {reason}
            </p>
          ))}
          {quote && <blockquote className="border-l-2 border-border pl-3 break-words text-text-muted">“{quote}”</blockquote>}
        </div>
      )}
    </RoleRow>
  );
}

function Reasons({ title, reasons, note }: { title: string; reasons: string[]; note?: string }) {
  return (
    <section className="flex flex-col gap-1.5 text-sm">
      <h4 className="font-semibold">{title}</h4>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        {reasons.map((reason) => (
          <li key={reason} className="break-words">
            {reason}
          </li>
        ))}
      </ul>
      {note && <p className="text-text-muted">{note}</p>}
    </section>
  );
}

export function RoleGroup({ group, items, count, alone, today, timeZone }: { group: RecommendationGroup; items: Recommendation[]; count: number; /** Nothing else is on this page. */ alone: boolean; today: string; timeZone: string }) {
  const { label, meaning } = GROUPS[group];
  const list = (
    <>
      <div aria-hidden className={cn("hidden gap-3 border-b border-border pt-1 pr-6 pb-2 text-xs font-semibold text-text-muted lg:grid", group === "excluded" ? "pl-6" : "pl-14", COLUMNS)}>
        {HEADINGS.map((heading) => (
          <span key={heading}>{heading}</span>
        ))}
      </div>
      <ul className="divide-y divide-border [&_a]:scroll-mb-40 [&_button]:scroll-mb-40 [&_input]:scroll-mb-40">
        {items.map((item) => (
          <Role key={item.posting.id} item={item} today={today} timeZone={timeZone} />
        ))}
      </ul>
    </>
  );
  return (
    <Exhibit title={`${label}, ${count}`} actions={<EngineBadge engine="rules" />} source="public job feeds, listed below, and what you declared in Settings" flush>
      <p className="max-w-prose px-4 pb-3 text-sm text-text-muted lg:px-6">{meaning}</p>
      {group === "excluded" ? (
        <details open={alone} className="border-t border-border">
          <summary className="min-h-11 px-4 py-3 text-sm font-semibold text-accent-strong lg:px-6">Show {items.length === count ? plural(count, "role") : `${items.length} of ${count} roles`}</summary>
          <p className="max-w-prose px-4 pb-3 text-sm text-text-muted lg:px-6">These cannot be selected. If a reading is wrong, save the role and prepare it from My jobs.</p>
          {list}
        </details>
      ) : (
        list
      )}
    </Exhibit>
  );
}

/** The groups that have roles, but none on the page being shown. */
export function OtherGroups({ groups, counts, filters }: { groups: RecommendationGroup[]; counts: RecommendationPage["counts"]; filters: DiscoverFilters }) {
  return (
    <Exhibit title="On other pages" flush>
      <ul className="divide-y divide-border border-t border-border">
        {groups.map((group) => (
          <li key={group}>
            <Link href={discoverHref(filters, { group })} className="flex min-h-11 items-center justify-between gap-4 px-4 text-sm font-semibold text-accent-strong hover:bg-bg lg:px-6">
              {GROUPS[group].label}
              <span className="font-normal text-text tabular-nums">{plural(counts[group], "role")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Exhibit>
  );
}
