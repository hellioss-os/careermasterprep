"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Exhibit, Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import type { JobDraft } from "@/lib/jobs/parse";
import type { NewJobInput } from "@/lib/jobs/schema";
import { cn } from "@/lib/utils";
import { readJobLink, readJobText, saveJob, type LinkResult } from "@/server/jobs/actions";
import { JobFields, readFields } from "../job-fields";

const WAYS = { url: "From a link", text: "From pasted text", manual: "By hand" } as const;
type Way = keyof typeof WAYS;
const BLANK: JobDraft = { title: null, company: null, location: null, employmentType: null, salary: null, postedOn: null, deadline: null, description: "" };

type Review = { draft: JobDraft; url: string; note: string | null };

export function AddJob({ start }: { start: Way }) {
  const [way, setWay] = useState<Way>(start);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [savedBefore, setSavedBefore] = useState<string | null>(null);

  const receive = (result: LinkResult) => {
    setSavedBefore(result.status === "saved_before" ? result.id : null);
    setRefused(result.status === "refused" ? result.message : null);
    if (result.status === "read") setReview(result);
    if (result.status === "refused") {
      setUrl(result.url);
      setWay("text");
    }
  };
  const fromLink = useAction(readJobLink, receive);
  const fromText = useAction(readJobText, receive);

  const choose = (next: Way) => {
    setWay(next);
    setRefused(null);
    setSavedBefore(null);
    fromLink.reset();
    fromText.reset();
  };

  if (review) return <ReviewForm review={review} source={way} onBack={() => setReview(null)} />;

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div role="group" aria-label="How to add the job" className="grid grid-cols-3 gap-1 rounded-md border border-border-input bg-surface p-1">
        {Object.entries(WAYS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={way === key}
            onClick={() => choose(key as Way)}
            className={cn("min-h-11 rounded-sm px-2 text-sm font-semibold text-text-muted lg:min-h-9", way === key ? "bg-accent-soft text-accent-strong" : "hover:bg-bg")}
          >
            {label}
          </button>
        ))}
      </div>

      {savedBefore && (
        <Notice title="You already saved this job">
          <Link href={`/jobs/${savedBefore}`} className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline">
            Open the saved job
          </Link>
        </Notice>
      )}
      {refused && (
        <Notice tone="warning" title="The app did not read this page">
          <p>{refused}</p>
          <p className="mt-1">Open the job yourself, copy its text and paste it below. The link is kept.</p>
        </Notice>
      )}

      {way === "url" && (
        <Exhibit title="Link to the job">
          <form
            method="post"
            className="flex flex-col items-start gap-4 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              fromLink.run({ url });
            }}
          >
            <Field
              label="Web address"
              className="w-full"
              error={fromLink.fieldErrors.url ?? fromLink.error}
              hint="The app opens this one page once. It never opens LinkedIn, Indeed, Glassdoor, Glints or JobStreet, because they do not allow it. For those, the link is kept and you paste the text."
            >
              <Input type="text" inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </Field>
            <Button type="submit" pending={fromLink.pending}>
              {fromLink.pending ? "Reading the page" : "Read the page"}
            </Button>
          </form>
        </Exhibit>
      )}

      {way === "text" && (
        <Exhibit title="Text of the posting">
          <form
            method="post"
            className="flex flex-col items-start gap-4 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              fromText.run({ url, text });
            }}
          >
            <Field label="Job text" className="w-full" error={fromText.fieldErrors.text ?? (fromText.fieldErrors.url ? undefined : fromText.error)} hint="Copy everything, including the requirements and how to apply.">
              <Textarea rows={12} className="min-h-64" value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Field label="Link, if you have it" className="w-full" error={fromText.fieldErrors.url}>
              <Input type="text" inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
            </Field>
            <Button type="submit" pending={fromText.pending}>
              {fromText.pending ? "Reading the text" : "Read the text"}
            </Button>
          </form>
        </Exhibit>
      )}

      {way === "manual" && <ReviewForm review={{ draft: BLANK, url: "", note: null }} source="manual" />}
    </div>
  );
}

function ReviewForm({ review, source, onBack }: { review: Review; source: Way; onBack?: () => void }) {
  const router = useRouter();
  const [found, setFound] = useState<{ status: "duplicate" | "similar"; id: string; input: NewJobInput } | null>(null);
  const [sent, setSent] = useState<NewJobInput | null>(null);
  const save = useAction(saveJob, (result) => {
    if (result.status === "created") router.push(`/jobs/${result.id}`);
    else if (sent) setFound({ status: result.status, id: result.id, input: sent });
  });
  const submit = (input: NewJobInput) => {
    setSent(input);
    setFound(null);
    save.run(input);
  };
  return (
    <Exhibit title={onBack ? "Check what was found, then save" : "Details of the job"} className="max-w-3xl">
      <form
        method="post"
        className="flex flex-col gap-5 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit({ ...readFields(e.currentTarget), source });
        }}
      >
        {review.note && <Notice tone="warning">{review.note}</Notice>}
        <JobFields values={review.draft} url={review.url} errors={save.fieldErrors} fromPosting={Boolean(onBack)} />
        {found && (
          <Notice title={found.status === "duplicate" ? "You already saved this job" : "You have a job with the same title, company and location"}>
            <div className="flex flex-wrap items-center gap-x-4">
              <Link href={`/jobs/${found.id}`} className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline">
                Open the saved job
              </Link>
              {found.status === "similar" && (
                <Button variant="ghost" size="sm" onClick={() => submit({ ...found.input, allowSimilar: true })}>
                  Save this one too
                </Button>
              )}
            </div>
          </Notice>
        )}
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={save.pending}>
            {save.pending ? "Saving the job" : "Save job"}
          </Button>
          {onBack && (
            <Button variant="secondary" onClick={onBack}>
              Go back
            </Button>
          )}
        </div>
      </form>
    </Exhibit>
  );
}
