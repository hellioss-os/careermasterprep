import type { ApplicationEvent } from "@/db";
import { Exhibit } from "@/components/ui/page";
import { formatDateTime } from "@/lib/dates";
import { STAGE_LABELS } from "@/lib/domain/stages";

function describe(e: ApplicationEvent) {
  const from = e.fromStage && STAGE_LABELS[e.fromStage];
  const to = e.toStage && STAGE_LABELS[e.toStage];
  switch (e.type) {
    case "created":
      return `Added at ${to ?? "an unknown stage"}`;
    case "stage_changed":
      return `Moved from ${from} to ${to}`;
    case "stage_corrected":
      return `Corrected from ${from} to ${to}`;
    case "message":
      return "Message added";
    case "cv_linked":
      return e.note || "CV changed";
    case "note":
      return e.note;
  }
}

export function History({ events, messageIds, timeZone }: { events: ApplicationEvent[]; messageIds: Set<string>; timeZone: string }) {
  return (
    <Exhibit title="History" source="recorded when each change was made here" flush>
      <ol className="divide-y divide-border border-t border-border">
        {events.map((e) => (
          <li key={e.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:justify-between sm:gap-4 lg:px-6">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-semibold">{describe(e)}</p>
              {(e.type === "stage_corrected" || e.type === "stage_changed") && e.note && <p className="text-text-muted">{e.note}</p>}
              {e.messageId &&
                (messageIds.has(e.messageId) ? (
                  <a href={`#message-${e.messageId}`} className="text-accent-strong underline">
                    {e.type === "message" ? "Read the message" : "Based on this message"}
                  </a>
                ) : (
                  <p className="text-text-muted">The message has been deleted.</p>
                ))}
            </div>
            <time dateTime={e.occurredAt.toISOString()} className="shrink-0 text-text-muted">
              {formatDateTime(e.occurredAt, timeZone)}
            </time>
          </li>
        ))}
      </ol>
    </Exhibit>
  );
}
