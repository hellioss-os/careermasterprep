import Link from "next/link";
import { Badge, EngineBadge } from "@/components/ui/badge";
import { Exhibit } from "@/components/ui/page";
import { daysBetween, formatDate, relativeDay } from "@/lib/dates";
import type { Recommendation, RecommendationGroup } from "@/lib/domain/discovery";
import { countryName } from "@/lib/profile/countries";
import { cn, plural } from "@/lib/utils";
import { SponsorshipBadge, SponsorshipEvidence } from "../evidence";
import type { ExcerptFrom } from "@/lib/jobs/excerpt";
import { PublishedOn } from "../published-on";
import { RoleRow } from "./role-row";
import { checkedLine, excerptFrom, GROUPS, postingAction, publishedOn, webLink } from "./view";

const COLUMNS = "lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.5fr)_6rem_7.5rem_9.5rem_5rem]";
const HEADINGS = ["Role", "Place and country", "Posted", "Deadline", "Sponsorship", "Fit"];

function Cell({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0 text-sm break-words", className)}>
      <span className="block text-xs text-text-muted lg:sr-only">{label}</span>
      {children}
    </div>
  );
}

/** The saved jobs that still hold only an excerpt, by job id. */
type Excerpts = ReadonlyMap<string, ExcerptFrom>;

function Role({ item, today, timeZone, excerpts }: { item: Recommendation; today: string; timeZone: string; excerpts: Excerpts }) {
  const { posting, reasons, sponsorship, relevance, relevanceReasons, graduation } = item;
  // Once the person has added the text to their saved job, nothing is missing any more.
  const excerpt = item.savedJobId ? (excerpts.get(item.savedJobId) ?? null) : posting.textKind === "snippet" ? excerptFrom(posting) : null;
  const excluded = item.group === "excluded";
  const left = posting.deadline ? daysBetween(today, posting.deadline) : null;
  const place = posting.location;
  const countries = posting.countries.map(countryName).filter((name) => !place?.toLowerCase().includes(name.toLowerCase()));
  // The reasons of an exclusion normally quote the vacancy. The evidence steps in when they do not.
  const quote = excluded && !reasons.some((r) => /[“"]/.test(r)) ? sponsorship.evidence.find((e) => e.excerpt)?.excerpt : undefined;
  return (
    <RoleRow
      id={posting.id}
      name={`${posting.title} at ${posting.company}`}
      link={postingAction(posting)}
      excerpt={excerpt}
      savedJobId={item.savedJobId}
      selectable={!excluded}
      details={
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="flex min-w-0 flex-col gap-2">
            <h4 className="text-sm font-semibold">Sponsorship</h4>
            <SponsorshipEvidence sponsorship={sponsorship} />
          </section>
          <div className="flex min-w-0 flex-col gap-5">
            {item.otherPlaces.length > 0 && (
              <section className="flex flex-col gap-1.5 text-sm">
                <h4 className="font-semibold">Other listings of this role</h4>
                <ul className="flex flex-col">
                  {item.otherPlaces.map(({ place: other, url }) => (
                    <li key={url}>
                      <OtherPlace place={other ?? "Place not stated"} href={webLink(url)} role={posting.title} />
                    </li>
                  ))}
                </ul>
                <p className="text-text-muted">Each has its own page and its own application. Saving keeps the one shown above.</p>
              </section>
            )}
            <Reasons title={`Why it is under “${GROUPS[item.group].label}”`} reasons={reasons} />
            {relevance === null ? (
              <Reasons title="Why there is no fit score" reasons={["Fit compares a role with your goals, and you have not set any."]} />
            ) : (
              <Reasons title={`Why fit is ${relevance} out of 100`} reasons={relevanceReasons} note="Fixed rules compare the title, place and stated experience with your goals. It is not your chance of an offer." />
            )}
            <Reasons title="Your graduation date" reasons={[`${GRADUATION[graduation.verdict]}${graduation.quote ? ` The vacancy says: “${graduation.quote}”` : ""}`]} />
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
          {item.otherPlaces.length > 0 && <span className="block text-xs">and {plural(item.otherPlaces.length, "more listing")}, linked under Evidence and reasons</span>}
          {(countries.length > 0 || !posting.countries.length) && <span className="block text-xs text-text-muted">{countries.join(", ") || "Country not stated"}</span>}
        </Cell>
        <Cell label="Posted">
          {posting.postedOn ? formatDate(posting.postedOn) : <span className="text-text-muted">Date not given</span>}
          {posting.postedOn && daysBetween(posting.postedOn, today) > 365 && <span className="block text-xs font-semibold text-warning">Over a year ago</span>}
        </Cell>
        <Cell label="Deadline">
          {posting.deadline ? (
            <>
              {formatDate(posting.deadline)}
              <span className={cn("block text-xs", left! >= 0 && left! <= 7 ? "font-semibold text-warning" : "text-text-muted")}>{left! < 0 ? "Passed" : `Closes ${relativeDay(posting.deadline, today)}`}</span>
            </>
          ) : (
            <span className="text-text-muted">Not stated</span>
          )}
        </Cell>
        <Cell label="Sponsorship">
          <SponsorshipBadge status={sponsorship.status} />
        </Cell>
        <Cell label="Fit">{relevance === null ? <span className="text-text-muted">Not scored</span> : <span className="tabular-nums">{relevance} of 100</span>}</Cell>
      </div>
      <div className="flex flex-col gap-1 pt-1 text-sm">
        <PublishedOn places={publishedOn(posting, item.alsoOn)} name={`${posting.title} at ${posting.company}`}>
          {checkedLine(posting, today, timeZone)}
        </PublishedOn>
        {graduation.verdict !== "not_stated" && (
          <p>
            <Badge tone={graduation.verdict === "fits" ? "success" : "danger"}>{graduation.verdict === "fits" ? "Fits your graduation date" : "Outside your graduation date"}</Badge>
          </p>
        )}
        {!excluded && relevance !== null && relevanceReasons.length > 0 && <p className="max-w-prose break-words text-text-muted">{relevanceReasons.slice(0, 2).join(" ")}</p>}
        {excerpt && !excluded && (
          <p className="max-w-prose break-words">
            <span className="font-semibold">Only a short excerpt is known.</span> Read the full vacancy on {excerpt.site}, and paste its text when you tailor your CV.
          </p>
        )}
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

function OtherPlace({ place, href, role }: { place: string; href: string | null; role: string }) {
  if (!href) return <>{place}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${role} in ${place}, in a new tab`} className="inline-flex min-h-11 items-center break-words text-accent-strong hover:underline lg:min-h-6">
      {place}
    </a>
  );
}

const GRADUATION = {
  fits: "The stated graduation window or level includes you.",
  does_not_fit: "The stated graduation window or level does not include you.",
  not_stated: "Nothing here settles whether your graduation date fits.",
};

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

export function RoleGroup({ group, items, count, alone, today, timeZone, all, excerpts, order }: { /** Where all of the group is listed, when this shows only part. */ all: string | null; group: RecommendationGroup; items: Recommendation[]; count: number; /** Nothing else is on this page. */ alone: boolean; today: string; timeZone: string; excerpts: Excerpts; /** Within the group, in words. */ order: string }) {
  const { label, meaning } = GROUPS[group];
  const more = all && (
    <Link href={all} className="flex min-h-11 items-center border-t border-border px-4 text-sm font-semibold text-accent-strong hover:bg-bg lg:px-6">
      See {count} roles: {label.toLowerCase()}
    </Link>
  );
  const list = (
    <>
      <div aria-hidden className={cn("hidden gap-3 border-b border-border pt-1 pr-6 pb-2 text-xs font-semibold text-text-muted lg:grid", group === "excluded" ? "pl-6" : "pl-14", COLUMNS)}>
        {HEADINGS.map((heading) => (
          <span key={heading}>{heading}</span>
        ))}
      </div>
      <ul className="divide-y divide-border [&_a]:scroll-mb-40 [&_button]:scroll-mb-40 [&_input]:scroll-mb-40">
        {items.map((item) => (
          <Role key={item.posting.id} item={item} today={today} timeZone={timeZone} excerpts={excerpts} />
        ))}
      </ul>
      {more}
    </>
  );
  return (
    <Exhibit title={`${label}, ${count}`} actions={<EngineBadge engine="rules" />} source={`the sources named above and what you declared in Settings, ${order}`} flush>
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
