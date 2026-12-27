"use client";
import { Button } from "@/components/ui/button";
import { Exhibit } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { addFullText } from "../discover/actions";
import type { ExcerptFrom } from "@/lib/jobs/excerpt";
import { FullText, Problem } from "../full-text";

export function AddText({ id, from }: { id: string; from: ExcerptFrom }) {
  const { run, pending, error, fieldErrors } = useAction(addFullText);
  return (
    <Exhibit title="Only a short excerpt is known">
      <form
        method="post"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run({ kind: "job", id, text: String(new FormData(e.currentTarget).get("text") ?? "") });
        }}
      >
        <p className="max-w-prose text-sm">This vacancy was found through search, so the checks below rest on a few words. What they do not say stays unknown until you add the text.</p>
        <FullText name="text" from={from} required error={fieldErrors.text} />
        <Problem>{fieldErrors.text ? undefined : error}</Problem>
        <Button type="submit" className="self-start" pending={pending}>
          {pending ? "Saving text" : "Save text"}
        </Button>
      </form>
    </Exhibit>
  );
}
