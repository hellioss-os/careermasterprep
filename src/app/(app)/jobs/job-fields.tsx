"use client";
import { Field, Input, Textarea } from "@/components/ui/field";
import type { JobDraft } from "@/lib/jobs/parse";

export type FieldErrors = Record<string, string[] | undefined>;

export function readFields(form: HTMLFormElement) {
  const data = new FormData(form);
  const get = (name: string) => String(data.get(name) ?? "");
  return {
    title: get("title"),
    company: get("company"),
    location: get("location"),
    employmentType: get("employmentType"),
    salary: get("salary"),
    postedOn: get("postedOn"),
    deadline: get("deadline"),
    url: get("url"),
    description: get("description"),
  };
}

/** `fromPosting` marks blanks as "Not stated", so an empty field reads as a finding and not as an error. */
export function JobFields({ values, url, errors, fromPosting, textLocked }: { values: JobDraft; url: string; errors: FieldErrors; fromPosting: boolean; textLocked?: boolean }) {
  const hint = (value: string | null, extra?: string) => [fromPosting && !value && "Not stated.", extra].filter(Boolean).join(" ") || undefined;
  const text = (name: "title" | "company" | "location" | "employmentType" | "salary", label: string, extra?: string) => (
    <Field label={label} error={errors[name]} hint={hint(values[name], extra)}>
      <Input name={name} defaultValue={values[name] ?? ""} maxLength={200} autoComplete="off" />
    </Field>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {text("title", "Job title")}
      {text("company", "Company")}
      {text("location", "Location")}
      {text("employmentType", "Type of job")}
      <Field label="Posted on" error={errors.postedOn} hint={hint(values.postedOn)}>
        <Input type="date" name="postedOn" defaultValue={values.postedOn ?? ""} />
      </Field>
      <Field label="Deadline" error={errors.deadline} hint={hint(values.deadline)}>
        <Input type="date" name="deadline" defaultValue={values.deadline ?? ""} />
      </Field>
      {text("salary", "Salary")}
      <Field label="Link" error={errors.url}>
        <Input type="text" inputMode="url" name="url" defaultValue={url} autoComplete="off" />
      </Field>
      {textLocked ? (
        <input type="hidden" name="description" value="" />
      ) : (
        <Field
          label="Job text"
          className="sm:col-span-2"
          error={errors.description}
          hint="Keep the requirements in here. The eligibility and fit checks read this text."
        >
          <Textarea name="description" defaultValue={values.description} rows={12} className="min-h-64" />
        </Field>
      )}
    </div>
  );
}
