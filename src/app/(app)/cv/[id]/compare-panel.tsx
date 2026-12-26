import { EmptyState, Exhibit } from "@/components/ui/page";
import { diffContent } from "@/lib/cv/diff";
import type { CvContent } from "@/lib/domain/cv";
import { plural } from "@/lib/utils";

const places = <T extends { where: string }>(list: T[]) => [...Map.groupBy(list, (l) => l.where)];

function Lines({ title, lines, tone }: { title: string; lines: { text: string; where: string }[]; tone: string }) {
  if (!lines.length) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-border py-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {places(lines).map(([where, list]) => (
        <div key={where} className="flex flex-col gap-1">
          <p className="text-xs break-words text-text-muted">{where}</p>
          <ul className="flex flex-col gap-1">
            {list.map((l, i) => (
              <li key={i} className={`border-l-4 pl-3 text-sm break-words ${tone}`}>
                {l.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** What this CV has, lacks or says differently, compared with where it came from. */
export function Differences({ before, after, label }: { before: CvContent; after: CvContent; label: string }) {
  const diff = diffContent(before, after);
  const none = !diff.leftOut.length && !diff.added.length && !diff.changed.length;
  return (
    <>
      <p className="pb-3 text-sm">
        {none ? `Every line is the same as in ${label}.` : `Compared with ${label}: ${plural(diff.same, "line")} the same, ${diff.leftOut.length} left out, ${diff.changed.length} reworded, ${diff.added.length} new.`}
      </p>
      {diff.changed.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-border py-4">
          <h3 className="text-sm font-semibold">Reworded</h3>
          <ul className="flex flex-col gap-4">
            {diff.changed.map((c, i) => (
              <li key={i} className="flex flex-col gap-1 text-sm">
                <span className="text-xs break-words text-text-muted">{c.where}</span>
                <del className="break-words text-text-muted">{c.before}</del>
                <ins className="break-words no-underline">{c.after}</ins>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Lines title="Left out" lines={diff.leftOut} tone="border-warning" />
      <Lines title="New" lines={diff.added} tone="border-success" />
    </>
  );
}

export function ComparePanel({ origin, content }: { origin: { label: string; content: CvContent } | null; content: CvContent }) {
  return (
    <Exhibit title="Original against this version" source={origin ? "line by line, by fixed rules" : undefined}>
      {origin ? <Differences before={origin.content} after={content} label={origin.label} /> : <EmptyState title="Nothing to compare with yet">Confirm career facts first. This page then shows which of them this CV uses.</EmptyState>}
    </Exhibit>
  );
}
