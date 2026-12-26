"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { cn, plural } from "@/lib/utils";
import { finishAssessment, saveAnswer } from "@/server/assessments/actions";
import type { AttemptView } from "@/server/assessments/attempts";
import { Stopwatch } from "../../interview/stopwatch";
import { QuestionSource } from "./question-source";

export function Player({ attempt }: { attempt: Extract<AttemptView, { status: "active" }> }) {
  const router = useRouter();
  const { questions } = attempt;
  const [answers, setAnswers] = useState(attempt.answers);
  const [current, setCurrent] = useState(() => Math.max(0, questions.findIndex((q) => !attempt.answers[q.id])));
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const heading = useRef<HTMLLegendElement>(null);
  const finish = useAction(finishAssessment, () => {
    router.refresh();
    window.scrollTo(0, 0);
  });
  const question = questions[current]!;
  const left = questions.filter((q) => !answers[q.id]).length;

  const choose = (optionId: string) => {
    const before = answers[question.id];
    setFailure(null);
    setAnswers((a) => ({ ...a, [question.id]: optionId }));
    startSaving(async () => {
      const problem = await saveAnswer({ attemptId: attempt.id, questionId: question.id, optionId }).then(
        (r) => (r.ok ? null : r.error),
        () => "Could not reach the server, so that answer was not saved. Choose it again.",
      );
      if (!problem) return;
      setFailure(problem);
      setAnswers(({ [question.id]: _, ...rest }) => (before ? { ...rest, [question.id]: before } : rest));
    });
  };
  const go = (to: number) => {
    setCurrent(to);
    setFailure(null);
    heading.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <PageHeader title={left === 0 ? "Every question is answered. Finish to see your score" : `${plural(left, "question")} left in ${attempt.name.toLowerCase()}`} lead="Practice questions by MasterPrep, not a real employer's test. You can change an answer until you finish." />
      <Exhibit
        title={`Question ${current + 1} of ${questions.length}`}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 text-sm">
            <span className="text-text-muted">Suggested time {timeText(question.seconds)}</span>
            <Stopwatch key={question.id} autoStart label="Your time" />
          </div>
        }
      >
        <div className="flex flex-col gap-6 pt-2">
          <QuestionSource question={question} />
          <fieldset className="flex max-w-2xl flex-col gap-2">
            <legend ref={heading} tabIndex={-1} className="pb-3 text-base font-semibold outline-none">
              {question.prompt}
            </legend>
            {question.options.map((o) => (
              <label key={o.id} className={cn("flex min-h-11 items-center gap-3 rounded-md border px-3 py-2 text-base hover:bg-accent-soft", answers[question.id] === o.id ? "border-accent bg-accent-soft" : "border-border-input")}>
                <input type="radio" name={question.id} value={o.id} checked={answers[question.id] === o.id} onChange={() => choose(o.id)} className="size-4 shrink-0 accent-accent" />
                {o.text}
              </label>
            ))}
          </fieldset>
          <p role="status" className="min-h-5 text-sm text-text-muted">
            {saving ? "Saving…" : answers[question.id] && !failure ? "Answer saved" : ""}
          </p>
          {(failure ?? finish.error) && <Notice tone="danger">{failure ?? finish.error}</Notice>}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={current === 0} onClick={() => go(current - 1)}>
              Previous
            </Button>
            {current < questions.length - 1 && (
              <Button variant={left === 0 ? "secondary" : "primary"} onClick={() => go(current + 1)}>
                Next
              </Button>
            )}
            <Dialog>
              <DialogTrigger asChild>
                <Button variant={left === 0 || current === questions.length - 1 ? "primary" : "ghost"} disabled={saving} className="ml-auto">
                  Finish
                </Button>
              </DialogTrigger>
              <DialogContent
                title="Finish and see your score?"
                description={left ? `${plural(left, "question")} without an answer will count as wrong. You cannot change answers afterwards.` : "You cannot change answers afterwards."}
              >
                <div className="flex flex-wrap gap-2">
                  <Button pending={finish.pending} onClick={() => finish.run({ attemptId: attempt.id })}>
                    {finish.pending ? "Finishing…" : "Finish the test"}
                  </Button>
                  <DialogClose asChild>
                    <Button variant="secondary">Keep going</Button>
                  </DialogClose>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </Exhibit>
      <nav aria-label="Questions">
        <ol className="grid max-w-md grid-cols-8 gap-1">
          {questions.map((q, i) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === current ? "step" : undefined}
                aria-label={`Question ${i + 1}, ${answers[q.id] ? "answered" : "not answered"}`}
                className={cn("h-11 w-full rounded-md border text-sm font-semibold", answers[q.id] ? "border-transparent bg-accent-soft text-accent-strong" : "border-border-input bg-surface", i === current && "border-nav ring-1 ring-nav")}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}

const timeText = (s: number) => [Math.floor(s / 60) && `${Math.floor(s / 60)} min`, s % 60 && `${s % 60} s`].filter(Boolean).join(" ");
