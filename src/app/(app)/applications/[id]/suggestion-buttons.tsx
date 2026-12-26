"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";
import { STAGE_LABELS, type Stage } from "@/lib/domain/stages";
import { approveSuggestion, dismissSuggestion } from "@/server/messages/actions";
import { SubmittedDialog } from "./submitted-dialog";

export function SuggestionButtons({ messageId, from, to, unsure, today }: { messageId: string; from: Stage; to: Stage; unsure: boolean; today: string }) {
  const [asking, setAsking] = useState(false);
  const approve = useAction(approveSuggestion, () => setAsking(false));
  const dismiss = useAction(dismissSuggestion);
  const error = approve.error ?? dismiss.error;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={unsure ? "secondary" : "primary"}
          pending={approve.pending}
          disabled={dismiss.pending}
          onClick={() => (to === "submitted" ? setAsking(true) : approve.run({ id: messageId, from }))}
        >
          {approve.pending ? "Moving…" : `Move to ${STAGE_LABELS[to]}`}
        </Button>
        <Button variant={unsure ? "ghost" : "secondary"} size="sm" pending={dismiss.pending} disabled={approve.pending} onClick={() => dismiss.run({ id: messageId })}>
          {dismiss.pending ? "Dismissing…" : "Dismiss"}
        </Button>
      </div>
      {error && !asking && <Notice tone="danger">{error}</Notice>}
      <SubmittedDialog
        open={asking}
        onOpenChange={setAsking}
        pending={approve.pending}
        error={approve.error}
        today={today}
        onConfirm={(submittedOn) => approve.run({ id: messageId, from, submittedByMe: true, submittedOn })}
      />
    </div>
  );
}
