"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { completeNextAction, setNextAction } from "@/server/applications/actions";

/** `children` shows the current action. Give this a key of the action, so a saved change closes the form. */
export function NextAction({ id, nextAction, nextActionDue, children }: { id: string; nextAction: string; nextActionDue: string | null; children?: React.ReactNode }) {
  const [editing, setEditing] = useState(!nextAction);
  const save = useAction(setNextAction, () => setEditing(false));
  const done = useAction(completeNextAction);

  if (!editing) {
    return (
      <div className="flex flex-col gap-3">
        {children}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" pending={done.pending} onClick={() => done.run({ id, nextAction })}>
            {done.pending ? "Marking…" : "Mark as done"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            Change
          </Button>
        </div>
        {done.error && <Notice tone="danger">{done.error}</Notice>}
      </div>
    );
  }
  return (
    <form
      method="post"
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save.run({ id, nextAction: String(form.get("nextAction")), nextActionDue: String(form.get("nextActionDue")) });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
        <Field label="What to do next" error={save.fieldErrors.nextAction}>
          <Input name="nextAction" defaultValue={nextAction} maxLength={300} autoComplete="off" />
        </Field>
        <Field label="Do it by" error={save.fieldErrors.nextActionDue}>
          <Input name="nextActionDue" type="date" defaultValue={nextActionDue ?? ""} />
        </Field>
      </div>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" size="sm" pending={save.pending}>
          {save.pending ? "Saving…" : "Save next action"}
        </Button>
        {nextAction && (
          <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
