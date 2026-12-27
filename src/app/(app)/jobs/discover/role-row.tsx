"use client";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import type { ExcerptFrom } from "@/lib/jobs/excerpt";
import { PrepareOne, TailorCv } from "../role-actions";
import { SelectBox, useSelection } from "../selection";
import { dismissRole, saveRole, undoDismissRole } from "./actions";

type Props = {
  id: string;
  /** Title and company, for labels that must say which row they belong to. */
  name: string;
  /** Where to apply or read the vacancy, in the words of the button. */
  link: { label: string; href: string } | null;
  excerpt: ExcerptFrom | null;
  savedJobId: string | null;
  selectable: boolean;
  details: React.ReactNode;
  children: React.ReactNode;
};

/** The parts of a row that react. What it says is rendered on the server and passed in. */
export function RoleRow({ id, name, link, excerpt, savedJobId, selectable, details, children }: Props) {
  const panel = useId();
  const { has, remove, replace } = useSelection();
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const [cameBack, setCameBack] = useState(false);
  const [savedNow, setSavedNow] = useState<string | null>(null);
  const jobId = savedJobId ?? savedNow;
  // Chosen as a vacancy, then saved elsewhere: it stays the same choice.
  const posting = { kind: "posting" as const, id, name, excerpt };
  const item = jobId && !has(posting) ? { kind: "job" as const, id: jobId, name, excerpt } : posting;

  const save = useAction(saveRole, (savedId) => {
    setSavedNow(savedId);
    replace(posting, { kind: "job", id: savedId, name, excerpt });
  });
  const dismiss = useAction(dismissRole, () => {
    setGone(true);
    remove(item);
  });
  const undo = useAction(undoDismissRole, () => {
    setGone(false);
    setCameBack(true);
  });
  const error = save.error ?? dismiss.error ?? undo.error;
  const problem = error && (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  );

  if (gone)
    return (
      <li className="flex flex-wrap items-center gap-x-4 bg-bg px-4 py-1.5 text-sm lg:px-6">
        <span className="min-w-0 flex-1 break-words text-text-muted">Dismissed {name}.</span>
        {/* The button that had the focus is gone, so it moves here. */}
        <Button variant="ghost" size="sm" autoFocus pending={undo.pending} aria-label={`Undo dismissing ${name}`} onClick={() => undo.run({ id })}>
          Undo
        </Button>
        {problem}
      </li>
    );

  return (
    <li className="flex gap-3 px-4 py-3 lg:px-6">
      {selectable && <SelectBox item={item} className="lg:mt-0" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {children}
        <div className="-mx-3 flex flex-wrap items-center">
          {link && (
            <Button asChild variant="ghost" size="sm">
              <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`${link.label}: ${name}, in a new tab`}>
                {link.label}
                <ExternalLink aria-hidden />
              </a>
            </Button>
          )}
          {jobId ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/jobs/${jobId}`} aria-label={`Open saved job: ${name}`}>
                Open saved job
              </Link>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" pending={save.pending} aria-label={`Save ${name}`} onClick={() => save.run({ id })}>
              Save
            </Button>
          )}
          {selectable && (
            <>
              <TailorCv item={item} variant="ghost" size="sm" />
              <PrepareOne item={item} variant="ghost" size="sm" />
            </>
          )}
          <Button variant="ghost" size="sm" autoFocus={cameBack} pending={dismiss.pending} aria-label={`Dismiss ${name}`} onClick={() => dismiss.run({ id })}>
            Dismiss
          </Button>
          <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={panel} aria-label={`Evidence and reasons for ${name}`} onClick={() => setOpen(!open)}>
            {open ? "Hide evidence" : "Evidence and reasons"}
          </Button>
        </div>
        {problem}
        <div id={panel} hidden={!open} className="mt-1 rounded-md bg-bg p-4">
          {details}
        </div>
      </div>
    </li>
  );
}
