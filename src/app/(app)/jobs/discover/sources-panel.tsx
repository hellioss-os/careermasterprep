import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { PLATFORM_LABELS, type PlatformStatus, type RecommendationPage, type SourceStatus } from "@/lib/domain/discovery";
import { cn, plural } from "@/lib/utils";
import { ADAPTER_NAMES, sourcesLine, STATES } from "./view";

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

function PlatformRow({ status: { platform, state, note, openRoles, checkedAt, problem }, timeZone }: { status: PlatformStatus; timeZone: string }) {
  const { label, tone } = STATES[state];
  return (
    <li className="grid gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_minmax(0,1fr)] lg:px-6">
      <span className="flex min-w-0 flex-wrap items-center gap-2 self-start">
        <span className="font-semibold">{PLATFORM_LABELS[platform]}</span>
        <Badge tone={tone}>{label}</Badge>
      </span>
      <span className="min-w-0 break-words">
        {problem && <span className="block">{problem}</span>}
        <span className="text-text-muted">{note}</span>
      </span>
      <span className="text-text-muted">
        <span className="block text-text">{plural(openRoles, "open role")} read</span>
        {checkedAt ? `Checked ${formatDateTime(checkedAt, timeZone)}` : "Not checked yet"}
      </span>
    </li>
  );
}

/** One line that says how reading goes, and behind it every place that is read. */
export function SourcesPanel({ page: { platforms, sources, refreshedAt }, timeZone, refresh }: { page: Pick<RecommendationPage, "platforms" | "sources" | "refreshedAt">; timeZone: string; refresh: React.ReactNode }) {
  const failed = sources.filter((s) => !s.ok && s.checkedAt);
  const waiting = sources.filter((s) => !s.checkedAt);
  const read = sources.filter((s) => s.ok);
  const trouble = platforms.length ? platforms.some((p) => p.state === "failing") : failed.length > 0;
  return (
    <details id="sources" className="group min-w-0 rounded-lg border border-border bg-surface">
      <summary className="flex min-h-11 list-none items-center gap-2 px-4 py-2 text-sm lg:px-6 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", trouble ? "bg-warning" : "bg-success", !refreshedAt && "bg-border-input")} />
        <span className="min-w-0 flex-1 break-words">
          <span className="font-semibold sm:hidden">{sourcesLine(platforms, sources, true)}</span>
          <span className="font-semibold max-sm:hidden">{sourcesLine(platforms, sources)}</span>
          {refreshedAt && <span className="text-text-muted max-sm:hidden">. Last read {formatDateTime(refreshedAt, timeZone)}</span>}
        </span>
        <span className="shrink-0 font-semibold text-accent-strong">
          <span className="group-open:hidden">Details</span>
          <span className="hidden group-open:inline">Hide</span>
          <span className="sr-only"> of the sources</span>
        </span>
      </summary>
      <div className="flex flex-wrap items-start justify-between gap-4 border-t border-border px-4 py-4 lg:px-6">
        <p className="max-w-prose text-sm text-text-muted">This is a chosen set of employers and job boards, not the whole market. Job boards that do not let other apps read their pages are known only from what a search index shows of them.</p>
        {refresh}
      </div>
      {platforms.length > 0 && (
        <section className="border-t border-border">
          <h2 className="px-4 pt-3 pb-1 text-sm font-semibold lg:px-6">Platforms</h2>
          <ul className="divide-y divide-border">
            {platforms.map((p) => (
              <PlatformRow key={p.platform} status={p} timeZone={timeZone} />
            ))}
          </ul>
        </section>
      )}
      <section className="border-t border-border">
        <h2 className="px-4 pt-3 pb-1 text-sm font-semibold lg:px-6">Employers</h2>
        {failed.length > 0 && (
          <ul className="divide-y divide-border">
            {failed.map((s) => (
              <Row key={`${s.adapter} ${s.board}`} source={s} timeZone={timeZone} />
            ))}
          </ul>
        )}
        {read.length > 0 && (
          <details className="border-t border-border first:border-t-0">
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
      </section>
      <div className="flex flex-col gap-3 border-t border-border px-4 py-4 text-sm lg:px-6">
        <p className="max-w-prose">Found a role somewhere else? Bring it in yourself, and it gets the same checks.</p>
        <AddOwn />
      </div>
    </details>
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
