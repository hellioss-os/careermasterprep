"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import type { CareerFact } from "@/db/schema";
import { FACT_KINDS, type FactKind } from "@/lib/profile/schemas";
import { deleteFact, reviewFact, saveFact } from "@/server/profile/actions";

const dates = (fact: CareerFact) => [fact.startDate, fact.endDate].filter(Boolean).join(" to ");

function FactForm({ fact, onDone }: { fact?: CareerFact; onDone: () => void }) {
  const [kind, setKind] = useState<FactKind>(fact?.kind ?? "experience");
  const { run, pending, error, fieldErrors } = useAction(saveFact, onDone);
  const labels = FACT_KINDS[kind];
  return (
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const text = (name: string) => String(form.get(name) ?? "");
        run({ id: fact?.id, kind, title: text("title"), organization: text("organization"), startDate: text("startDate"), endDate: text("endDate"), detail: text("detail") });
      }}
    >
      <Field label="Type">
        <Select value={kind} onChange={(e) => setKind(e.target.value as FactKind)}>
          {Object.entries(FACT_KINDS).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={labels.title} error={fieldErrors.title}>
        <Input name="title" defaultValue={fact?.title} maxLength={200} required />
      </Field>
      {labels.organization && (
        <Field label={labels.organization} error={fieldErrors.organization}>
          <Input name="organization" defaultValue={fact?.organization} maxLength={200} />
        </Field>
      )}
      {kind !== "skill" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" error={fieldErrors.startDate}>
            <Input name="startDate" placeholder="Jun 2026" defaultValue={fact?.startDate} maxLength={40} />
          </Field>
          <Field label="To" error={fieldErrors.endDate}>
            <Input name="endDate" placeholder="Expected Aug 2027" defaultValue={fact?.endDate} maxLength={40} />
          </Field>
        </div>
      )}
      <Field label="Details" hint="What you did and what came of it. A CV may only use numbers written here." error={fieldErrors.detail}>
        <Textarea name="detail" rows={5} defaultValue={fact?.detail} maxLength={3000} />
      </Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" pending={pending}>
        {pending ? "Saving…" : fact ? "Save fact" : "Add fact"}
      </Button>
    </form>
  );
}

export function AddFactButton() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          Add a fact
        </Button>
      </DialogTrigger>
      <DialogContent title="Add a fact" description="Only add what you could back up in an interview.">
        <FactForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditButton({ fact, label }: { fact: CareerFact; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {label ? (
          <Button variant="secondary" size="sm">
            {label}
          </Button>
        ) : (
          <Button variant="ghost" size="icon" aria-label={`Edit ${fact.title}`}>
            <Pencil aria-hidden />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title="Edit fact">
        <FactForm fact={fact} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Summary({ fact }: { fact: CareerFact }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <p className="font-semibold break-words">
        {fact.title}
        {fact.organization && <span className="font-normal"> at {fact.organization}</span>}
      </p>
      {dates(fact) && <p className="text-sm text-text-muted">{dates(fact)}</p>}
      {fact.detail && <p className="max-w-prose text-sm break-words whitespace-pre-line">{fact.detail}</p>}
    </div>
  );
}

export function FactRow({ fact }: { fact: CareerFact }) {
  const { run, pending, error } = useAction(deleteFact);
  return (
    <li className="flex items-start gap-2 px-4 py-3 lg:px-6">
      <Summary fact={fact} />
      <EditButton fact={fact} />
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Delete ${fact.title}`}>
            <Trash2 aria-hidden />
          </Button>
        </DialogTrigger>
        <DialogContent title={`Delete ${fact.title}?`} description="CV lines that rest on this fact will fail the truth check until you link them to another one.">
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" pending={pending} onClick={() => run({ id: fact.id })}>
              Delete fact
            </Button>
            <DialogClose asChild>
              <Button variant="secondary">Keep it</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </li>
  );
}

export function SuggestionRow({ fact, fileName }: { fact: CareerFact; fileName: string | null }) {
  const { run, pending, error } = useAction(reviewFact);
  return (
    <li className="flex flex-col gap-3 px-4 py-4 lg:px-6">
      <Badge className="self-start">{FACT_KINDS[fact.kind].label}</Badge>
      <Summary fact={fact} />
      {fact.sourceQuote && (
        <blockquote className="max-w-prose border-l-2 border-border pl-3 text-sm break-words whitespace-pre-line text-text-muted">
          {fact.sourceQuote}
          <footer className="mt-1 text-xs">Found in {fileName ?? "a CV you have since deleted"}</footer>
        </blockquote>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" pending={pending} onClick={() => run({ id: fact.id, status: "confirmed" })}>
          Confirm
        </Button>
        <EditButton fact={fact} label="Edit, then confirm" />
        <Button size="sm" variant="ghost" pending={pending} onClick={() => run({ id: fact.id, status: "rejected" })}>
          Reject
        </Button>
      </div>
    </li>
  );
}
