"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { apply, checkFit, dismiss, removeJob, restore } from "@/server/jobs/actions";

const Problem = ({ children }: { children?: string }) =>
  children ? (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  ) : null;

export function StartApplication({ id, company, title }: { id: string; company: string | null; title: string | null }) {
  const router = useRouter();
  const start = useAction(apply, (applicationId) => router.push(`/applications/${applicationId}`));
  const label = start.pending ? "Starting application" : "Start application";
  if (company && title)
    return (
      <div className="flex flex-col gap-1">
        <Button pending={start.pending} onClick={() => start.run({ id })}>
          {label}
        </Button>
        <Problem>{start.error}</Problem>
      </div>
    );
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Start application</Button>
      </DialogTrigger>
      <DialogContent title="Start application" description="The posting does not state everything an application needs. What you enter here is used for the application only.">
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            start.run({ id, company: String(data.get("company") ?? ""), title: String(data.get("title") ?? "") });
          }}
        >
          {!company && (
            <Field label="Company" error={start.fieldErrors.company}>
              <Input name="company" required maxLength={200} autoComplete="off" />
            </Field>
          )}
          {!title && (
            <Field label="Job title" error={start.fieldErrors.title}>
              <Input name="title" required maxLength={200} autoComplete="off" />
            </Field>
          )}
          <Problem>{start.error}</Problem>
          <Button type="submit" pending={start.pending}>
            {label}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ManageJob({ id, name, status, hasApplication }: { id: string; name: string; status: "saved" | "applied" | "dismissed"; hasApplication: boolean }) {
  const router = useRouter();
  const dismissing = useAction(dismiss);
  const removing = useAction(removeJob, () => router.push("/jobs"));
  return (
    <div className="flex flex-col gap-1">
      <div className="-mx-3 flex flex-wrap">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/jobs/${id}/edit`}>Edit</Link>
        </Button>
        {status === "saved" && (
          <Button variant="ghost" size="sm" pending={dismissing.pending} onClick={() => dismissing.run({ id })}>
            Dismiss
          </Button>
        )}
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm">
              Delete
            </Button>
          </DialogTrigger>
          <DialogContent
            title="Delete this job?"
            description={`${name}, its saved text and its fit check will be deleted for good. ${hasApplication ? "Your application stays, without the link to this job." : "Dismiss it instead if you may want it back."}`}
          >
            <Problem>{removing.error}</Problem>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" pending={removing.pending} onClick={() => removing.run({ id })}>
                {removing.pending ? "Deleting job" : "Delete job"}
              </Button>
              <DialogClose asChild>
                <Button variant="secondary">Keep job</Button>
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <Problem>{dismissing.error}</Problem>
    </div>
  );
}

export function DismissedNotice({ id }: { id: string }) {
  const undo = useAction(restore);
  return (
    <Notice className="flex flex-wrap items-center justify-between gap-2 py-1">
      <span>You dismissed this job.</span>
      <Button variant="ghost" size="sm" pending={undo.pending} onClick={() => undo.run({ id })}>
        Undo
      </Button>
      <Problem>{undo.error}</Problem>
    </Notice>
  );
}

/** `aiReason` says why AI cannot be asked. The rules always work. */
export function FitButtons({ id, checked, aiReason }: { id: string; checked: boolean; aiReason: string | null }) {
  const rules = useAction(checkFit);
  const ai = useAction(checkFit);
  const busy = rules.pending || ai.pending;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={busy} pending={rules.pending} onClick={() => rules.run({ id, engine: "rules" })}>
          {rules.pending ? "Checking fit" : checked ? "Check fit again" : "Check fit"}
        </Button>
        <Button variant="secondary" size="sm" disabled={busy || aiReason !== null} pending={ai.pending} aria-describedby={aiReason ? "ai-reason" : undefined} onClick={() => ai.run({ id, engine: "ai" })}>
          {ai.pending ? "Asking AI" : "Ask AI"}
        </Button>
        {aiReason && (
          <span id="ai-reason" className="text-sm text-text-muted">
            {aiReason}
          </span>
        )}
      </div>
      <Problem>{rules.error ?? ai.error}</Problem>
    </div>
  );
}
