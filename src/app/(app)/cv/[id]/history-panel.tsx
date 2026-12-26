"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { fitCv } from "@/lib/cv/page";
import { formatDateTime } from "@/lib/dates";
import type { CvContent } from "@/lib/domain/cv";
import { CV_TEMPLATE_LABELS, type CvTemplate } from "@/lib/domain/preparation";
import { plural } from "@/lib/utils";
import { previewCvRevision, restoreCvRevision } from "@/server/cv/actions";
import { Differences } from "./compare-panel";
import { PagePreview } from "./page-preview";

export type Revision = { id: string; reason: string; template: CvTemplate; createdAt: string };
type Restored = { updatedAt: string; content: CvContent | null; template: CvTemplate };
type Props = { versionId: string; updatedAt: string; revisions: Revision[]; content: CvContent; timeZone: string; dirty: boolean; onRestored: (saved: Restored) => void };

const RESTORED = /^Restored from (\d{4}-.+Z)$/;

export function HistoryPanel({ versionId, updatedAt, revisions, content, timeZone, dirty, onRestored }: Props) {
  const [open, setOpen] = useState<{ id: string; content: CvContent; template: CvTemplate } | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const load = useAction(previewCvRevision, setOpen);
  const restore = useAction(restoreCvRevision, (saved) => {
    setOpen(null);
    onRestored(saved);
  });
  const when = (iso: string) => formatDateTime(new Date(iso), timeZone);
  const reason = (r: Revision) => {
    const from = RESTORED.exec(r.reason)?.[1];
    return from ? `Restored from ${when(from)}` : r.reason;
  };
  const shown = open && revisions.find((r) => r.id === open.id);

  return (
    <>
      <Exhibit title="History" flush source={revisions.length ? `${plural(revisions.length, "saved state")} of this version${revisions.length === 100 ? ", the latest ones" : ""}` : undefined}>
        {revisions.length === 0 ? (
          <div className="px-4 lg:px-6">
            <EmptyState title="No history yet">Every save adds the state of this CV here, so you can go back to it.</EmptyState>
          </div>
        ) : (
          <ol className="border-t border-border">
            {revisions.map((r, i) => (
              <li key={r.id} className="flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between lg:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold break-words">{reason(r)}</p>
                  <p className="text-xs text-text-muted">
                    {when(r.createdAt)}. {CV_TEMPLATE_LABELS[r.template]}
                    {i === 0 && ". The latest one"}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="self-start"
                  aria-pressed={open?.id === r.id}
                  pending={load.pending && asked === r.id}
                  onClick={() => {
                    setAsked(r.id);
                    load.run({ id: versionId, revisionId: r.id });
                  }}
                >
                  Look at it
                </Button>
              </li>
            ))}
          </ol>
        )}
        {(load.error || restore.error) && (
          <div className="px-4 py-3 lg:px-6">
            <Notice tone="danger">{load.error ?? restore.error}</Notice>
          </div>
        )}
      </Exhibit>
      {open && shown && (
        <Exhibit
          title={`As it was on ${when(shown.createdAt)}`}
          actions={
            <Button pending={restore.pending} disabled={dirty} onClick={() => restore.run({ id: versionId, revisionId: open.id, updatedAt })}>
              {restore.pending ? "Restoring" : "Restore this state"}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-text-muted">{dirty ? "Save or undo your changes first, then you can restore this state." : "Restoring adds it to the history as a new state. Nothing you saved later is lost."}</p>
            <Differences before={open.content} after={content} label="that state" />
            <PagePreview pages={fitCv(open.content, open.template).pages} template={open.template} />
          </div>
        </Exhibit>
      )}
    </>
  );
}
