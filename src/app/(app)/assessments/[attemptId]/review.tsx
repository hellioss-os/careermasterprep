import Link from "next/link";
import { Badge, EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, PageHeader } from "@/components/ui/page";
import type { AttemptView } from "@/server/assessments/attempts";
import { StartButton } from "../start-button";
import { QuestionSource } from "./question-source";

export function Review({ attempt }: { attempt: Extract<AttemptView, { status: "completed" }> }) {
  const { questions, correct, total } = attempt;
  const wrong = total - correct;
  return (
    <>
      <PageHeader
        title={wrong === 0 ? `You got all ${total} right` : `You got ${correct} of ${total} right. Read ${wrong === 1 ? "the one you missed" : `the ${wrong} you missed`} first`}
        lead="These are practice questions by MasterPrep. The score is about these questions only and does not predict a real test."
        actions={
          <>
            <StartButton setId={attempt.setId} label="Try again" />
            <Button asChild variant="secondary">
              <Link href="/assessments">All assessments</Link>
            </Button>
          </>
        }
      />
      <Exhibit title={attempt.name} actions={<EngineBadge engine="rules" />} source="a fixed answer key written by MasterPrep" flush>
        <ol className="divide-y divide-border">
          {questions.map((q, i) => {
            const right = q.chosen === q.answer;
            const text = (id: string | null) => q.options.find((o) => o.id === id)?.text;
            return (
              <li key={q.id}>
                <details open={!right} className="group">
                  <summary className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 lg:px-6">
                    <span className="font-semibold">Question {i + 1}</span>
                    <Badge tone={right ? "success" : q.chosen ? "danger" : "neutral"}>{right ? "Right" : q.chosen ? "Wrong" : "Not answered"}</Badge>
                    <span aria-hidden className="ml-auto text-sm font-semibold text-accent-strong">
                      <span className="group-open:hidden">Show</span>
                      <span className="hidden group-open:inline">Hide</span>
                    </span>
                    <span className="w-full text-sm text-text-muted">{q.prompt}</span>
                  </summary>
                  <div className="flex flex-col gap-4 px-4 pb-5 lg:px-6">
                    <QuestionSource question={q} />
                    <dl className="grid max-w-2xl grid-cols-[8rem_minmax(0,1fr)] gap-y-1 text-sm">
                      <dt className="text-text-muted">Your answer</dt>
                      <dd>{text(q.chosen) ?? "None"}</dd>
                      <dt className="text-text-muted">Right answer</dt>
                      <dd className="font-semibold">{text(q.answer)}</dd>
                    </dl>
                    <p className="max-w-prose text-sm">{q.explanation}</p>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </Exhibit>
    </>
  );
}
