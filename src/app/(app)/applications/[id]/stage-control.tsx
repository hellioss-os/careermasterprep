"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { isClosed, STAGES, type Stage } from "@/lib/domain/stages";
import { usualNextStage } from "@/lib/tracker/list";
import { stageLabel } from "@/lib/tracker/stages";
import { correctStage, moveStage } from "@/server/applications/actions";
import { SubmittedDialog } from "./submitted-dialog";

function StageOptions({ except }: { except: Stage }) {
  return STAGES.filter((s) => s !== except).map((s) => (
    <option key={s} value={s}>
      {stageLabel(s)}
    </option>
  ));
}

/** Give this a key of the current stage, so a finished move resets it. */
export function StageControl({ id, stage, today }: { id: string; stage: Stage; today: string }) {
  const [to, setTo] = useState<Stage>(usualNextStage(stage) ?? "preparing");
  const [asking, setAsking] = useState(false);
  const move = useAction(moveStage, () => setAsking(false));

  if (isClosed(stage)) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-text-muted">This application is closed. If that is wrong, fix it with a note.</p>
        <FixMistake id={id} stage={stage} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <form
        method="post"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (to === "submitted") setAsking(true);
          else move.run({ id, from: stage, to });
        }}
      >
        <Field label="Move to" className="w-full sm:w-56">
          <Select value={to} onChange={(e) => setTo(e.target.value as Stage)}>
            <StageOptions except={stage} />
          </Select>
        </Field>
        <Button type="submit" pending={move.pending}>
          {move.pending ? "Moving…" : "Move stage"}
        </Button>
        <FixMistake id={id} stage={stage} />
      </form>
      {move.error && !asking && <Notice tone="danger">{move.error}</Notice>}
      <SubmittedDialog open={asking} onOpenChange={setAsking} pending={move.pending} error={move.error} today={today} onConfirm={(submittedOn) => move.run({ id, from: stage, to: "submitted", submittedByMe: true, submittedOn })} />
    </div>
  );
}

function FixMistake({ id, stage }: { id: string; stage: Stage }) {
  const [open, setOpen] = useState(false);
  const { run, pending, error, fieldErrors, reset } = useAction(correctStage, () => setOpen(false));
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost">Fix a mistake</Button>
      </DialogTrigger>
      <DialogContent title="Fix the stage" description={`It is at ${stageLabel(stage)} now. The history keeps the old entry and adds your correction.`}>
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run({ id, from: stage, to: form.get("to") as Stage, note: String(form.get("note")) });
          }}
        >
          <Field label="Correct stage" error={fieldErrors.to}>
            <Select name="to">
              <StageOptions except={stage} />
            </Select>
          </Field>
          <Field label="What was wrong" error={fieldErrors.note}>
            <Textarea name="note" maxLength={500} required placeholder="I picked the wrong application" />
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" pending={pending}>
              {pending ? "Saving…" : "Save correction"}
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
