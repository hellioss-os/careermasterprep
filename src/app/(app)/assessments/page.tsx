import type { Metadata } from "next";
import Link from "next/link";
import { EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, PageHeader } from "@/components/ui/page";
import { SETS } from "@/content/assessments";
import { suggestedMinutes } from "@/lib/assessments/score";
import { requireUser } from "@/lib/auth/user";
import { formatDateTime } from "@/lib/dates";
import { plural } from "@/lib/utils";
import { listAttempts, type AttemptSummary } from "@/server/assessments/attempts";
import { StartButton } from "./start-button";

export const metadata: Metadata = { title: "Assessments" };

function headline(attempts: AttemptSummary[]): string {
  const open = attempts.filter((a) => a.active).length;
  if (open === 1) return "One practice test is waiting for you to finish it";
  if (open > 1) return `${open} practice tests are waiting for you to finish them`;
  const last = attempts[0];
  if (last?.correct != null) return `You got ${last.correct} of ${last.total} right in your last practice test`;
  return "Try eight reasoning questions before an employer sends you theirs";
}

export default async function AssessmentsPage() {
  const user = await requireUser();
  const attempts = await listAttempts(user.id);
  return (
    <>
      <PageHeader
        title={headline(attempts)}
        lead="These are practice questions written by MasterPrep, not a real employer's test. A score shows how you did on these questions. It does not predict how you will do elsewhere."
      />
      {SETS.map((set) => {
        const mine = attempts.filter((a) => a.setId === set.id);
        const open = mine.find((a) => a.active);
        return (
          <Exhibit key={set.id} title={set.name} source={mine.length ? "your attempts here, scored against a fixed answer key" : undefined} actions={mine.length ? <EngineBadge engine="rules" /> : undefined} flush>
            <div className="flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
              <p className="max-w-prose text-sm">
                {set.description} {plural(set.questions.length, "question")}, about {suggestedMinutes(set)} minutes.
              </p>
              {!open && <StartButton setId={set.id} label={mine.length ? "Try again" : "Start"} about={`${mine.length ? "Try again" : "Start"}: ${set.name}`} />}
            </div>
            {mine.length > 0 && (
              <ul className="divide-y divide-border border-t border-border">
                {mine.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 text-sm lg:px-6">
                    <span className="text-text-muted">{formatDateTime(a.startedAt, user.profile.timeZone)}</span>
                    {a.active ? (
                      <span className="flex items-center gap-3">
                        {a.answered} of {a.total} answered
                        <Button asChild size="sm">
                          <Link href={`/assessments/${a.id}`} aria-label={`Continue: ${set.name}`}>
                            Continue
                          </Link>
                        </Button>
                      </span>
                    ) : (
                      <span className="flex items-center gap-3">
                        <span>
                          <strong className="tabular-nums">
                            {a.correct} of {a.total}
                          </strong>{" "}
                          right
                        </span>
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/assessments/${a.id}`} aria-label={`Review: ${set.name}, ${a.correct} of ${a.total} right`}>
                            Review
                          </Link>
                        </Button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Exhibit>
        );
      })}
    </>
  );
}
