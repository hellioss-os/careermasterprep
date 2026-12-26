"use client";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { useState } from "react";
import { getAIFeedback } from "@/server/interview/actions";

export function AIFeedbackButton({ sessionId, again }: { sessionId: string; again: boolean }) {
  const [message, setMessage] = useState<string | null>(null);
  const { run, pending, error } = useAction(getAIFeedback, (result) => setMessage(result.message));
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="secondary"
        pending={pending}
        onClick={() => {
          setMessage(null);
          run({ sessionId });
        }}
      >
        {pending ? "Asking for AI feedback…" : again ? "Ask for AI feedback again" : "Ask for AI feedback"}
      </Button>
      <p className="text-xs text-text-muted">This sends the interview text to the AI service. Its feedback replaces the feedback shown here.</p>
      {(message ?? error) && <Notice tone="warning">{message ?? error}</Notice>}
    </div>
  );
}
