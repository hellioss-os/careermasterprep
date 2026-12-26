"use client";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { deleteMessage } from "@/server/messages/actions";

export function DeleteMessage({ id, name }: { id: string; name: string }) {
  const { run, pending, error } = useAction(deleteMessage);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="-mr-3 text-text-muted" aria-label={`Delete message: ${name}`}>
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent title="Delete this message?" description="Its text and any open suggestion are removed for good. The stage does not change, and the history still shows that a message was added.">
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" pending={pending} onClick={() => run({ id })}>
            {pending ? "Deleting…" : "Delete message"}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">Keep it</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
