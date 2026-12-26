"use client";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { STAGES, type Stage } from "@/lib/domain/stages";
import { isSent, stageLabel } from "@/lib/tracker/stages";
import { createApplication, editApplication } from "@/server/applications/actions";

export type ApplicationValues = {
  id: string;
  company: string;
  roleTitle: string;
  location: string;
  deadline: string | null;
  nextAction: string;
  nextActionDue: string | null;
  submittedOn: string | null;
  notes: string;
  stage: Stage;
  updatedAt: Date;
};

/** Adds an application, or edits one when `application` is given. The stage of an existing one moves on its own page, so it reaches the history. */
export function ApplicationForm({ application, today }: { application?: ApplicationValues; today: string }) {
  const create = useAction(createApplication);
  const edit = useAction(editApplication);
  const { pending, error, fieldErrors } = application ? edit : create;
  const [stage, setStage] = useState<Stage>(application?.stage ?? "preparing");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const values = {
      company: text("company"),
      roleTitle: text("roleTitle"),
      location: text("location"),
      deadline: text("deadline"),
      nextAction: text("nextAction"),
      nextActionDue: text("nextActionDue"),
      submittedOn: text("submittedOn"),
      notes: text("notes"),
    };
    // The date is shown only after submitting. Leaving it out keeps what is saved.
    if (application) edit.run({ ...values, submittedOn: isSent(stage) ? values.submittedOn : undefined, id: application.id, updatedAt: application.updatedAt.toISOString() });
    else create.run({ ...values, stage });
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-6 rounded-lg border border-border bg-surface p-4 lg:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company" error={fieldErrors.company}>
          <Input name="company" defaultValue={application?.company} maxLength={200} autoComplete="off" required />
        </Field>
        <Field label="Role" error={fieldErrors.roleTitle}>
          <Input name="roleTitle" defaultValue={application?.roleTitle} maxLength={200} autoComplete="off" required />
        </Field>
        <Field label="Location" error={fieldErrors.location}>
          <Input name="location" defaultValue={application?.location} maxLength={200} autoComplete="off" />
        </Field>
        {!application && (
          <Field label="Stage" hint="Where it stands now. MasterPrep never submits anything for you." error={fieldErrors.stage}>
            <Select value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {stageLabel(s)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Application deadline" hint="The last day to apply." error={fieldErrors.deadline}>
          <Input name="deadline" type="date" defaultValue={application?.deadline ?? ""} />
        </Field>
        {isSent(stage) && (
          <Field label="Date you submitted" error={fieldErrors.submittedOn}>
            <Input name="submittedOn" type="date" max={today} defaultValue={application?.submittedOn ?? ""} />
          </Field>
        )}
      </div>
      <fieldset className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[1fr_12rem]">
        <legend className="sr-only">Next action</legend>
        <Field label="Next action" hint="One thing to do, such as “Finish the numerical test”." error={fieldErrors.nextAction}>
          <Input name="nextAction" defaultValue={application?.nextAction} maxLength={300} autoComplete="off" />
        </Field>
        <Field label="Do it by" error={fieldErrors.nextActionDue}>
          <Input name="nextActionDue" type="date" defaultValue={application?.nextActionDue ?? ""} />
        </Field>
      </fieldset>
      <Field label="Notes" error={fieldErrors.notes}>
        <Textarea name="notes" defaultValue={application?.notes} maxLength={10_000} rows={5} />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          {application ? (pending ? "Saving…" : "Save changes") : pending ? "Adding…" : "Add application"}
        </Button>
        <Button variant="ghost" asChild>
          <Link href={application ? `/applications/${application.id}` : "/applications"}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
