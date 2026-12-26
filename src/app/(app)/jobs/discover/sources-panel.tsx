import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit } from "@/components/ui/page";
import { formatDateTime } from "@/lib/dates";
import type { SourceStatus } from "@/lib/domain/discovery";
import { plural } from "@/lib/utils";
import { ADAPTER_NAMES } from "./view";

const NOT_COVERED: [string, string][] = [
  ["LinkedIn, Indeed, Glassdoor, Glints and JobStreet", "They do not let other apps read their vacancies, so nothing here comes from them."],
  ["Employers’ own application systems", "Many large firms, consulting firms among them, run a careers site without a public feed. Their roles are missing here even when they are open."],
];

function Row({ source: s, timeZone }: { source: SourceStatus; timeZone: string }) {
  return (
    <li className="grid gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1fr)] lg:px-6">
      <span className="min-w-0 break-words">
        <span className="font-semibold">{s.company}</span> <span className="text-text-muted">on {ADAPTER_NAMES[s.adapter]}</span>
      </span>
      <span className="min-w-0 break-words">
        {s.ok ? (
          plural(s.openRoles, "open role")
        ) : (
          <>
            <Badge tone="warning">Could not be read</Badge> {s.problem ?? "No reason was given."}
          </>
        )}
      </span>
      <span className="text-text-muted">{s.checkedAt ? `Checked ${formatDateTime(s.checkedAt, timeZone)}` : "Not checked yet"}</span>
    </li>
  );
}

export function SourcesPanel({ sources, timeZone }: { sources: SourceStatus[]; timeZone: string }) {
  const failed = sources.filter((s) => !s.ok && s.checkedAt);
  const waiting = sources.filter((s) => !s.checkedAt);
  const read = sources.filter((s) => s.ok);
  return (
    <section id="sources" className="scroll-mt-6">
      <Exhibit title="Where these come from" flush>
        <p className="max-w-prose px-4 pb-3 text-sm text-text-muted lg:px-6">
          Vacancies are read from public feeds: those of employers’ hiring systems, and those of open job boards. This is a chosen set, not the whole market.
        </p>
        {failed.length > 0 && (
          <ul className="divide-y divide-border border-t border-border">
            {failed.map((s) => (
              <Row key={`${s.adapter} ${s.board}`} source={s} timeZone={timeZone} />
            ))}
          </ul>
        )}
        {read.length > 0 && (
          <details className="border-t border-border">
            <summary className="min-h-11 px-4 py-3 text-sm font-semibold text-accent-strong lg:px-6">Show {plural(read.length, "source")} that could be read</summary>
            <ul className="divide-y divide-border border-t border-border">
              {read.map((s) => (
                <Row key={`${s.adapter} ${s.board}`} source={s} timeZone={timeZone} />
              ))}
            </ul>
          </details>
        )}
        {waiting.length > 0 && (
          <p className="border-t border-border px-4 py-3 text-sm lg:px-6">
            {waiting.length === sources.length ? "No source has been read yet. After the first check, each one is listed here with its result." : `${plural(waiting.length, "more source")} will be read at the next checks.`}
          </p>
        )}
        <div className="flex flex-col gap-3 border-t border-border px-4 py-4 text-sm lg:px-6">
          <h3 className="font-semibold">Not covered</h3>
          <dl className="grid max-w-prose gap-2">
            {NOT_COVERED.map(([name, why]) => (
              <div key={name}>
                <dt className="font-semibold">{name}</dt>
                <dd className="text-text-muted">{why}</dd>
              </div>
            ))}
          </dl>
          <p className="max-w-prose">Found a role there? Bring it in yourself, and it gets the same checks.</p>
          <AddOwn />
        </div>
      </Exhibit>
    </section>
  );
}

export const AddOwn = () => (
  <div className="flex flex-wrap gap-2">
    <Button asChild variant="secondary">
      <Link href="/jobs/new">Add by link</Link>
    </Button>
    <Button asChild variant="secondary">
      <Link href="/jobs/new?way=text">Paste text</Link>
    </Button>
  </div>
);
