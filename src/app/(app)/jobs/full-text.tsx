import Link from "next/link";
import { Field, Textarea } from "@/components/ui/field";
import { LEAST_FULL_TEXT, type ExcerptFrom } from "@/lib/jobs/excerpt";

/** Where a person puts the words of a vacancy that the app may not read itself. */
export function FullText({ name, from, required, error }: { name: string; from: ExcerptFrom; required?: boolean; error?: string | string[] }) {
  return (
    <div className="flex flex-col gap-1">
      <Field label="Full text of the vacancy" hint={`Paste the text from ${from.site} so your CV can match it. Include what the role asks for.`} error={error}>
        <Textarea name={name} rows={6} minLength={LEAST_FULL_TEXT} required={required} className="max-h-72" />
      </Field>
      {from.href && (
        <a href={from.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-accent-strong underline">
          Open on {from.site}, in a new tab
        </a>
      )}
    </div>
  );
}

/** Says what went wrong, with the way to the page that solves it. */
export const Problem = ({ children }: { children?: string }) =>
  children ? (
    <p role="alert" className="text-sm text-danger">
      {children}
      {children.includes("Career facts page") && (
        <Link href="/profile" className="ml-1 inline-flex min-h-11 items-center font-semibold underline lg:min-h-0">
          Open Career facts
        </Link>
      )}
    </p>
  ) : null;
