"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { approvePreparation, prepareAnyway, removePreparation, reopenPreparation, retryPreparation } from "@/server/preparation/actions";

type Target = { id: string; name: string };
const Problem = ({ children }: { children?: string }) => (children ? <Notice tone="danger" className="w-full">{children}</Notice> : null);

export function Approve({ id, name, disabled }: Target & { disabled: boolean }) {
  const { run, pending, error } = useAction(approvePreparation);
  return (
    <>
      <Button size="sm" pending={pending} disabled={disabled} aria-label={`Approve ${name}`} onClick={() => run({ id })}>
        {pending ? "Approving…" : "Approve"}
      </Button>
      <Problem>{error}</Problem>
    </>
  );
}

export function Retry({ id, name }: Target) {
  const { run, pending, error } = useAction(retryPreparation);
  return (
    <>
      <Button size="sm" variant="secondary" pending={pending} aria-label={`Try again: ${name}`} onClick={() => run({ id })}>
        {pending ? "Adding…" : "Try again"}
      </Button>
      <Problem>{error}</Problem>
    </>
  );
}

export function Reopen({ id, name }: Target) {
  const { run, pending, error } = useAction(reopenPreparation);
  return (
    <>
      <Button size="sm" variant="ghost" pending={pending} aria-label={`Make changes to ${name}`} onClick={() => run({ id })}>
        {pending ? "Opening…" : "Make changes"}
      </Button>
      <Problem>{error}</Problem>
    </>
  );
}

export function PrepareAnyway({ id, name }: Target) {
  const { run, pending, error } = useAction(prepareAnyway);
  return (
    <>
      <Button size="sm" variant="secondary" pending={pending} aria-label={`Prepare anyway: ${name}`} onClick={() => run({ id })}>
        {pending ? "Adding…" : "Prepare anyway"}
      </Button>
      <Problem>{error}</Problem>
    </>
  );
}

export function Remove({ id, name, hasCv }: Target & { hasCv: boolean }) {
  const [open, setOpen] = useState(false);
  const { run, pending, error } = useAction(removePreparation, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Remove ${name}`}>
          Remove
        </Button>
      </DialogTrigger>
      <DialogContent title="Remove this job from the batch?" description={hasCv ? "The CV and the application stay where they are. You can add the job again with Try again." : "The job stays in your jobs. You can add it again with Try again."}>
        <p className="text-sm break-words">{name}</p>
        <Problem>{error}</Problem>
        <div className="flex flex-wrap gap-2">
          <Button pending={pending} onClick={() => run({ id })}>
            {pending ? "Removing…" : "Remove"}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">Keep it</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
