"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { plural } from "@/lib/utils";
import { approveAllReady } from "@/server/preparation/actions";

export function ApproveAll({ batchId, ready, blocked }: { batchId: string; ready: { id: string; name: string; letter: boolean }[]; blocked: number }) {
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState<string[]>([]);
  const { run, pending, error } = useAction(approveAllReady, (result) => {
    setLeft(result.left);
    if (!result.left.length) setOpen(false);
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setLeft([]);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary" disabled={!ready.length}>
          Approve all ready ({ready.length})
        </Button>
      </DialogTrigger>
      <DialogContent title={left.length ? "Some were not approved" : `Approve ${plural(ready.length, "application")}?`} description={left.length ? "They changed after you opened this list. Look at them again." : "You are approving the documents. Nothing is sent to an employer."}>
        <ul className="list-disc pl-5 text-sm break-words">
          {left.length ? left.map((name) => <li key={name}>{name}</li>) : ready.map((r) => <li key={r.id}>{r.name}: CV{r.letter && " and cover letter"}</li>)}
        </ul>
        {!left.length && blocked > 0 && <p className="text-sm text-text-muted">{plural(blocked, "other")} still {blocked === 1 ? "has" : "have"} something to fix and will not be approved.</p>}
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          {!left.length && (
            <Button pending={pending} onClick={() => run({ batchId, ids: ready.map((r) => r.id) })}>
              {pending ? "Approving…" : "Approve all"}
            </Button>
          )}
          <DialogClose asChild>
            <Button variant="ghost">{left.length ? "Close" : "Not yet"}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
