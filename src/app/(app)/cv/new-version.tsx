"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import type { CreateVersionInput } from "@/lib/cv/schemas";
import { plural } from "@/lib/utils";
import { CV_TEMPLATE_LABELS, CV_TEMPLATES, type CvTemplate } from "@/lib/domain/preparation";
import { createCvVersion, tailorCv } from "@/server/cv/actions";

type Choice = { id: string; name: string };
type Props = { primary: boolean; jobs: { id: string; label: string }[]; versions: Choice[]; files: Choice[]; factCount: number; job: { id: string; name: string } | null };

export function NewVersion({ primary, jobs, versions, files, factCount, job }: Props) {
  const router = useRouter();
  const [start, setStart] = useState<CreateVersionInput["start"] | "tailored">(factCount === 0 ? "blank" : job ? "tailored" : "facts");
  const make = useAction(createCvVersion, ({ id }) => router.push(`/cv/${id}`));
  const tailor = useAction(tailorCv, ({ cvVersionId }) => router.push(`/cv/${cvVersionId}`));
  const { pending, error, fieldErrors } = start === "tailored" ? { ...tailor, fieldErrors: tailor.fieldErrors as typeof make.fieldErrors } : make;
  const sources = start === "copy" ? versions : start === "file" ? files : null;

  return (
    <Dialog defaultOpen={job !== null}>
      <DialogTrigger asChild>
        <Button variant={primary ? "primary" : "secondary"}>New version</Button>
      </DialogTrigger>
      <DialogContent title="New CV version" description="Keep one version for each kind of role, or one for each job.">
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const name = String(data.get("name"));
            const template = (data.get("template") ?? undefined) as CvTemplate | undefined;
            if (start === "tailored") return tailor.run({ name, jobId: String(data.get("jobId")), template: template! });
            make.run({
              name,
              start,
              template,
              sourceId: sources ? String(data.get("sourceId") ?? "") || null : null,
              jobId: String(data.get("jobId")) || null,
            });
          }}
        >
          <Field label="Name" hint="Only you see this name." error={fieldErrors.name}>
            <Input name="name" required maxLength={120} defaultValue={job?.name ?? "General CV"} />
          </Field>
          <Field label="Start from" error={fieldErrors.start}>
            <Select value={start} onChange={(e) => setStart(e.target.value as typeof start)}>
              {factCount > 0 && jobs.length > 0 && <option value="tailored">My facts, chosen for one job</option>}
              <option value="facts" disabled={factCount === 0}>
                {factCount === 0 ? "Confirmed facts (none yet)" : `All ${plural(factCount, "confirmed fact")}`}
              </option>
              <option value="blank">A blank CV</option>
              {versions.length > 0 && <option value="copy">A copy of another version</option>}
              {files.length > 0 && <option value="file">An uploaded file, kept as it is</option>}
            </Select>
          </Field>
          {sources && (
            <Field key={start} label={start === "copy" ? "Version to copy" : "File to use"} error={fieldErrors.sourceId}>
              <Select name="sourceId" required>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {sources === null && (
            <Field label="Template" hint="You can change it later." error={fieldErrors.template}>
              <Select name="template" defaultValue="one_page">
                {CV_TEMPLATES.map((t) => (
                  <option key={t} value={t}>
                    {CV_TEMPLATE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field
            label="For a job"
            hint={start === "tailored" ? "Fixed rules pick the facts and lines that match the post, in your own words, and leave out what does not fit the page." : "The check then also looks for words copied from the job post."}
            error={fieldErrors.jobId}
          >
            <Select name="jobId" required={start === "tailored"} defaultValue={job?.id ?? ""}>
              <option value="">{start === "tailored" ? "Choose a job" : "No particular job"}</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </Select>
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" pending={pending}>
            {pending ? "Creating version" : "Create version"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
