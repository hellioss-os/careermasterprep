import { Badge, type Tone } from "@/components/ui/badge";
import { formatDate } from "@/lib/dates";
import { SPONSORSHIP_LABELS, type Sponsorship, type SponsorshipStatus } from "@/lib/domain/mobility";
import { countryName } from "@/lib/profile/countries";
import { webLink } from "./discover/view";

const TONES: Record<SponsorshipStatus, Tone> = { explicit: "success", possible: "warning", graduate_route: "warning", none: "danger", authorization_required: "danger", unknown: "neutral" };

export const SponsorshipBadge = ({ status }: { status: SponsorshipStatus }) => (
  <Badge tone={TONES[status]} className="whitespace-normal">
    {SPONSORSHIP_LABELS[status].label}
  </Badge>
);

/** What is known about sponsorship, with the exact words and where they are from. */
export function SponsorshipEvidence({ sponsorship: { status, evidence } }: { sponsorship: Sponsorship }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <SponsorshipBadge status={status} />
        <span>{SPONSORSHIP_LABELS[status].meaning}</span>
      </p>
      {evidence.length > 0 && (
        <ul className="flex flex-col gap-4">
          {evidence.map((e, i) => {
            const link = webLink(e.sourceUrl);
            return (
              <li key={i} className="flex max-w-prose min-w-0 flex-col gap-1.5">
                <p className="font-semibold break-words">{e.claim}</p>
                {e.excerpt ? (
                  <blockquote className="border-l-2 border-border pl-3 break-words text-text-muted">“{e.excerpt}”</blockquote>
                ) : (
                  <p className="text-text-muted">This source is a register entry, so there is no passage to quote.</p>
                )}
                <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-0.5">
                  <dt className="flex items-center text-text-muted">Source</dt>
                  <dd className="break-words">
                    {link ? (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline lg:min-h-0">
                        {e.sourceName}
                      </a>
                    ) : (
                      e.sourceName
                    )}
                  </dd>
                  <dt className="text-text-muted">Source date</dt>
                  <dd>{e.sourceDate ? formatDate(e.sourceDate) : "Date not given"}</dd>
                  <dt className="text-text-muted">Checked</dt>
                  <dd>{formatDate(e.checkedOn)}</dd>
                  <dt className="text-text-muted">Country</dt>
                  <dd>{countryName(e.jurisdiction)}</dd>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      <p className="max-w-prose text-text-muted">Rules change. Only the employer or the official site can confirm what applies to you.</p>
    </div>
  );
}
