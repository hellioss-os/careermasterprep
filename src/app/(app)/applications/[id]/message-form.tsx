"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { MESSAGE_CHANNELS } from "@/lib/messages/channels";
import { addMessage } from "@/server/messages/actions";

export function MessageForm({ applicationId, today }: { applicationId: string; today: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending, error, fieldErrors, reset } = useAction(addMessage, () => setOpen(false));
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          Add a message
        </Button>
      </DialogTrigger>
      <DialogContent title="Add a message" description="MasterPrep is not connected to your inbox. Paste an email or chat here to keep it with this application.">
        <form
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const text = (name: string) => String(form.get(name) ?? "");
            run({
              applicationId,
              channel: text("channel") as keyof typeof MESSAGE_CHANNELS,
              sender: text("sender"),
              subject: text("subject"),
              body: text("body"),
              receivedOn: text("receivedOn"),
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Channel" error={fieldErrors.channel}>
              <Select name="channel">
                {Object.entries(MESSAGE_CHANNELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date received" error={fieldErrors.receivedOn}>
              <Input name="receivedOn" type="date" max={today} defaultValue={today} />
            </Field>
            <Field label="From" error={fieldErrors.sender}>
              <Input name="sender" maxLength={200} autoComplete="off" />
            </Field>
            <Field label="Subject" error={fieldErrors.subject}>
              <Input name="subject" maxLength={300} autoComplete="off" />
            </Field>
          </div>
          <Field label="Message" error={fieldErrors.body}>
            <Textarea name="body" rows={7} maxLength={20_000} required />
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" pending={pending}>
              {pending ? "Adding…" : "Add message"}
            </Button>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
