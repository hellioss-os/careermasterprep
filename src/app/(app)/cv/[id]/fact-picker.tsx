"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import type { FactInput } from "@/lib/ai/types";
import { dateRange } from "@/lib/cv/dates";
import { factLabel, KIND_LABELS } from "@/lib/cv/labels";
import { plural } from "@/lib/utils";

const search = (facts: FactInput[], query: string) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return facts.filter((f) => {
    const text = [KIND_LABELS[f.kind], f.title, f.organization, f.startDate, f.endDate, f.detail].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
};

function FactText({ fact }: { fact: FactInput }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="font-semibold break-words">{factLabel(fact)}</span>
      <span className="text-xs text-text-muted">{[KIND_LABELS[fact.kind], dateRange(fact.startDate, fact.endDate)].filter(Boolean).join(", ")}</span>
      {fact.detail && <span className="text-sm break-words whitespace-pre-line text-text-muted">{fact.detail}</span>}
    </span>
  );
}

function FactList({ facts, children }: { facts: FactInput[]; children: (fact: FactInput) => React.ReactNode }) {
  const [query, setQuery] = useState("");
  const found = search(facts, query);
  if (facts.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        You have no confirmed facts yet.{" "}
        <Link href="/profile" className="font-semibold text-accent-strong underline">
          Add or confirm facts
        </Link>{" "}
        first.
      </p>
    );
  }
  return (
    <>
      <Field label="Search your confirmed facts">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </Field>
      <ul className="max-h-[50dvh] overflow-y-auto border-y border-border">
        {found.map((f) => (
          <li key={f.id} className="border-b border-border last:border-b-0">
            {children(f)}
          </li>
        ))}
        {found.length === 0 && <li className="py-4 text-sm text-text-muted">No confirmed fact has these words.</li>}
      </ul>
    </>
  );
}

/** Shows what a line rests on, and lets the person choose the facts. */
export function Sources({ line, factIds, facts, max, onChange }: { line: string; factIds: string[]; facts: FactInput[]; max: number; onChange: (ids: string[]) => void }) {
  const known = factIds.flatMap((id) => facts.find((f) => f.id === id) ?? []);
  const unknown = factIds.filter((id) => !known.some((f) => f.id === id));
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
      <p className="min-w-0 flex-1 basis-48 break-words text-text-muted">
        {factIds.length === 0 && "No source yet"}
        {known.length > 0 && `Source: ${known.map(factLabel).join("; ")}`}
        {unknown.length > 0 && <span className="text-danger">{known.length > 0 ? "; " : "Source: "}a fact that is not confirmed</span>}
      </p>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" aria-label={`${factIds.length ? "Change sources" : "Link a fact"} for ${line}`}>
            {factIds.length ? "Change sources" : "Link a fact"}
          </Button>
        </DialogTrigger>
        <DialogContent title="Which facts support this line?" description={`Choose up to ${max}. Every number in the line must be in one of them.`}>
          {unknown.length > 0 && (
            <Button variant="secondary" onClick={() => onChange(known.map((f) => f.id))}>
              Remove {plural(unknown.length, "link")} to unconfirmed facts
            </Button>
          )}
          <FactList facts={facts}>
            {(f) => {
              const checked = factIds.includes(f.id);
              return (
                <label className="flex min-h-11 cursor-pointer items-start gap-3 px-1 py-3 hover:bg-bg has-disabled:cursor-not-allowed has-disabled:opacity-60">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-5 shrink-0 accent-accent"
                    checked={checked}
                    disabled={!checked && factIds.length >= max}
                    onChange={() => onChange(checked ? factIds.filter((id) => id !== f.id) : [...factIds, f.id])}
                  />
                  <FactText fact={f} />
                </label>
              );
            }}
          </FactList>
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Picks one fact to make an entry from. */
export function AddFromFact({ facts, disabled, onPick }: { facts: FactInput[]; disabled: boolean; onPick: (fact: FactInput) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" disabled={disabled}>
          Add from a fact
        </Button>
      </DialogTrigger>
      <DialogContent title="Add an entry from a fact" description="The entry starts with the fact's own words, already linked.">
        <FactList facts={facts}>
          {(f) => (
            <button
              type="button"
              className="flex min-h-11 w-full items-start px-1 py-3 text-left hover:bg-bg"
              onClick={() => {
                onPick(f);
                setOpen(false);
              }}
            >
              <FactText fact={f} />
            </button>
          )}
        </FactList>
      </DialogContent>
    </Dialog>
  );
}
