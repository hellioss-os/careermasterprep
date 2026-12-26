"use client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";

/** Asked every time an application is about to be marked as submitted. */
export function SubmittedDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  pending: boolean;
  error?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Did you submit this application yourself?"
        description="MasterPrep never submits anything for you. Mark it as submitted only after you have sent it on the company’s site."
      >
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button pending={pending} onClick={onConfirm}>
            {pending ? "Saving…" : "Yes, I submitted it"}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">Not yet</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
