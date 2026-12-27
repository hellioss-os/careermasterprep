import { Badge } from "@/components/ui/badge";
import { PLATFORM_LABELS } from "@/lib/domain/discovery";
import type { Place } from "./discover/view";

/** A badge for each place that lists the vacancy. The leading one has a button of its own, so only the others are links here. */
export function PublishedOn({ places: [first, ...others], name, children }: { places: Place[]; name: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="sr-only">Published on</span>
      {first && <Badge>{PLATFORM_LABELS[first.platform]}</Badge>}
      {others.map(({ platform, href }) =>
        href ? (
          <a key={platform} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${PLATFORM_LABELS[platform]}: ${name}, in a new tab`} className="inline-flex min-h-11 items-center lg:min-h-6">
            <Badge tone="info" className="underline">
              {PLATFORM_LABELS[platform]}
            </Badge>
          </a>
        ) : (
          <Badge key={platform}>{PLATFORM_LABELS[platform]}</Badge>
        ),
      )}
      <span className="min-w-0 text-text-muted">{children}</span>
    </div>
  );
}
