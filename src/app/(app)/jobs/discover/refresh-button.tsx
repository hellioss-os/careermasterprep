"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { checkForNewRoles } from "./actions";

/** `wait` is the time in milliseconds until the next check is allowed, 0 when it is now. */
export function RefreshButton({ lastRun, nextRun, wait }: { lastRun: string | null; nextRun: string | null; wait: number }) {
  const { run, pending, error } = useAction(checkForNewRoles);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setOver(true), Math.min(wait, 2 ** 31 - 1));
    return () => {
      clearTimeout(timer);
      setOver(false);
    };
  }, [wait]);
  const allowed = wait === 0 || over;
  return (
    <div className="flex max-w-64 flex-col items-start gap-1.5">
      <Button variant="secondary" pending={pending} disabled={!allowed} aria-describedby="refresh-note" onClick={() => run(null)}>
        {pending ? "Checking the sources" : "Check for new roles"}
      </Button>
      <p id="refresh-note" className="text-xs text-text-muted">
        {lastRun ? `Last run ${lastRun}.` : "Not run yet."}
        <br />
        {allowed ? "You can run it now." : `Can run again ${nextRun}.`}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
