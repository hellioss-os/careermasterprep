"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import type { JobDraft } from "@/lib/jobs/parse";
import { editJob } from "@/server/jobs/actions";
import { JobFields, readFields } from "../../job-fields";

export function EditJob({ id, url, values, textLocked }: { id: string; url: string; values: JobDraft; textLocked: boolean }) {
  const router = useRouter();
  const save = useAction(editJob, () => router.push(`/jobs/${id}`));
  return (
    <Exhibit title="Details of the job" className="max-w-3xl">
      <form
        method="post"
        className="flex flex-col gap-5 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.run({ id, ...readFields(e.currentTarget) });
        }}
      >
        <JobFields values={values} url={url} errors={save.fieldErrors} fromPosting={false} textLocked={textLocked} />
        {textLocked && (
          <p className="text-sm text-text-muted">The job text cannot be changed, so it stays a record of what the employer asked for. If it is wrong, delete the job and add it again.</p>
        )}
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={save.pending}>
            {save.pending ? "Saving changes" : "Save changes"}
          </Button>
          <Button asChild variant="secondary">
            <Link href={`/jobs/${id}`}>Cancel</Link>
          </Button>
        </div>
      </form>
    </Exhibit>
  );
}
