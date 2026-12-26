"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";
import { PREPARATION_LABELS } from "@/lib/domain/preparation";
import { plural } from "@/lib/utils";
import { prepareNext, stopBatch } from "@/server/preparation/actions";

/** Between two jobs, so the server and the AI service get a rest. */
const PAUSE = 1500;
/** Another tab is working. Look again after this. */
const LOOK_AGAIN = 5000;

/** Prepares one job after another while this page is open. Closing it pauses, opening it carries on. */
export function Runner({ batchId, left, done, total, waiting }: { batchId: string; left: number; done: number; total: number; waiting: number }) {
  const router = useRouter();
  const [said, setSaid] = useState("");
  const [halt, setHalt] = useState<{ message: string } | null>(null);
  const stopping = useRef(false);
  const stop = useAction(stopBatch, () => setSaid("Stopped. What was already prepared is kept."));
  // Nothing waits any more, so the reason for the pause is over. A job added later starts on its own.
  if (left === 0 && halt) setHalt(null);
  const working = left > 0 && halt === null;

  useEffect(() => {
    if (!working) return;
    let open = true;
    stopping.current = false;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    (async () => {
      // Leaves a moment for the pretend first mount of development, which would otherwise start two.
      await wait(200);
      while (open && !stopping.current) {
        const result = await prepareNext({ batchId }).catch(() => ({ ok: false as const, error: "Could not reach the server. Check your connection, then carry on." }));
        if (!open) return;
        if (!result.ok) return setHalt({ message: result.error });
        const step = result.data;
        if (step.state === "limited") return setHalt({ message: step.message });
        if (step.state === "done") return router.refresh();
        if (step.state === "worked") setSaid(`${step.job}: ${PREPARATION_LABELS[step.status].toLowerCase()}.`);
        else router.refresh();
        await wait(step.state === "busy" ? LOOK_AGAIN : PAUSE);
      }
      // Seen only when something is still waiting, for example because stopping failed.
      if (open) setHalt({ message: "Nothing new is started." });
    })();
    return () => {
      open = false;
    };
  }, [batchId, router, working]);

  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {left > 0 && (
        <section aria-label="Progress" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              {done} of {plural(total, "job")} done
            </p>
            {waiting > 0 && (
              <Button
                variant="secondary"
                size="sm"
                pending={stop.pending}
                onClick={() => {
                  stopping.current = true;
                  stop.run({ batchId });
                }}
              >
                {stop.pending ? "Stopping…" : "Stop"}
              </Button>
            )}
          </div>
          <div role="progressbar" aria-label="Jobs prepared" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-2 overflow-hidden rounded-full bg-bg">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
          {working && <p className="text-sm text-text-muted">Keep this page open. If you close it, the rest waits and carries on when you come back. Stop cancels what has not started and keeps what is done.</p>}
        </section>
      )}
      {left > 0 && halt && (
        <Notice tone="warning" title="Paused">
          <div className="flex flex-col items-start gap-2">
            <p>{halt.message}</p>
            <Button variant="secondary" size="sm" onClick={() => setHalt(null)}>
              Carry on
            </Button>
          </div>
        </Notice>
      )}
      {stop.error && <Notice tone="danger">{stop.error}</Notice>}
      <p role="status" className={said ? "text-sm text-text-muted" : "sr-only"}>
        {said}
      </p>
    </div>
  );
}
