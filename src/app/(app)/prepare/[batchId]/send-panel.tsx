"use client";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";
import { markSent } from "@/server/preparation/actions";
import { SubmittedDialog } from "../../applications/[id]/submitted-dialog";
import { DownloadButton } from "./download-button";
import { Reopen } from "./row-actions";

type Props = { id: string; name: string; cvId: string; letterHref: string | null; url: string | null; jobId: string; system: string | null; today: string; /** Said above the link when the employer has stopped listing it. */ takenDown: string | null; lastListed: string | null };

export function SendPanel({ id, name, cvId, letterHref, url, jobId, system, today, takenDown, lastListed }: Props) {
  const [asking, setAsking] = useState(false);
  const sent = useAction(markSent, () => setAsking(false));
  const checks = [
    `I attached the CV made for ${name}`,
    ...(letterHref ? ["The cover letter names the right employer"] : []),
    "My email address and phone number are right",
    "I answered the questions about the right to work truthfully",
    "I saw the employer’s confirmation",
  ];
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 lg:p-4">
      <p>
        <strong>Not sent yet.</strong> You send it on the employer’s own page{system && `, which runs on ${system}`}.
      </p>
      {takenDown && (
        <Notice tone="danger" title={takenDown}>
          It may no longer take applications. Look at the page before you spend time on it.
        </Notice>
      )}
      {lastListed && <p className="text-text-muted">It was still listed when we last checked, on {lastListed}.</p>}
      <div className="flex flex-wrap items-center gap-2">
        {url ? (
          <Button size="sm" asChild>
            <a href={url} target="_blank" rel="noopener noreferrer">
              Open the employer’s page
            </a>
          </Button>
        ) : (
          <p>
            This job has no link.{" "}
            <Link href={`/jobs/${jobId}/edit`} className="font-semibold text-accent-strong underline">
              Add the link
            </Link>
          </p>
        )}
        <DownloadButton href={`/api/cv/${cvId}/export?format=pdf`} label="CV as PDF" />
        <DownloadButton href={`/api/cv/${cvId}/export?format=docx`} label="CV as DOCX" />
        {letterHref && <DownloadButton href={`${letterHref}?format=docx`} label="Letter as DOCX" />}
      </div>
      <fieldset className="flex flex-col">
        <legend className="font-semibold">Check as you go</legend>
        {checks.map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-3 lg:min-h-8">
            <input type="checkbox" className="size-4 shrink-0 accent-accent" />
            <span className="min-w-0">{c}</span>
          </label>
        ))}
        <p className="text-xs text-text-muted">These ticks help you while you apply. They are not saved.</p>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" aria-label={`I submitted it: ${name}`} onClick={() => setAsking(true)}>
          I submitted it
        </Button>
        <Reopen id={id} name={name} />
      </div>
      <SubmittedDialog open={asking} onOpenChange={setAsking} pending={sent.pending} error={sent.error} today={today} onConfirm={(submittedOn) => sent.run({ id, submittedByMe: true, submittedOn })} />
    </div>
  );
}
