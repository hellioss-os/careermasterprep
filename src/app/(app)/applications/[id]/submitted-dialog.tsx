"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";

/** Asked every time an application is about to be marked as submitted. */
export function SubmittedDialog({
  open,
  onOpenChange,
  today,
  onConfirm,
  pending,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  /** The day they applied, or empty when they do not remember. */
  onConfirm: (submittedOn: string) => void;
  pending: boolean;
  error?: string;
}) {
  const [day, setDay] = useState(today);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Did you submit this application yourself?"
        description="MasterPrep never submits anything for you. Mark it as submitted only after you have sent it on the company’s site."
      >
        <Field label="Date you submitted" hint="Clear it if you do not remember.">
          <Input type="date" max={today} value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button pending={pending} onClick={() => onConfirm(day)}>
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
