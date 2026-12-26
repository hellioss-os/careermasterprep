"use client";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { deleteApplication } from "@/server/applications/actions";

export function DeleteApplication({ id, historyCount, messageCount, hasJob }: { id: string; historyCount: number; messageCount: number; hasJob: boolean }) {
  const { run, pending, error } = useAction(deleteApplication);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="-ml-3 self-start text-danger hover:bg-danger-soft">
          Delete application
        </Button>
      </DialogTrigger>
      <DialogContent title="Delete this application?" description="This cannot be undone. If the application only came to an end, move it to Rejected or Withdrawn instead.">
        <div className="flex flex-col gap-2 text-sm">
          <p>You will lose:</p>
          <ul className="list-disc pl-5">
            <li>its dates, next action and notes</li>
            <li>{plural(historyCount, "history entry", "history entries")}</li>
            {messageCount > 0 && <li>{plural(messageCount, "pasted message", "pasted messages")}</li>}
          </ul>
          <p className="text-text-muted">Your CVs and interview practice stay{hasJob ? ", and the job stays in your saved jobs" : ""}.</p>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" pending={pending} onClick={() => run({ id })}>
            {pending ? "Deleting…" : "Delete application"}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">Keep it</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
