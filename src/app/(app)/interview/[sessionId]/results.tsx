import Link from "next/link";
import { EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, PageHeader } from "@/components/ui/page";
import { aiStatus } from "@/lib/ai";
import type { RubricScore } from "@/lib/domain/interview";
import { highlights } from "@/lib/interview/feedback";
import { plural } from "@/lib/utils";
import type { SessionResults, SessionView } from "@/server/interview/sessions";
import { StartButton } from "../start-button";
import { AIFeedbackButton } from "./ai-feedback";
import { Transcript } from "./transcript";

export function Results({ view, results }: { view: SessionView; results: SessionResults }) {
  const { feedback, notReached, modelAnswer } = results;
  const answers = view.turns.filter((t) => t.role === "candidate").length;
  const stoppedEarly = view.step < view.steps.length - 1;
  const best = feedback && highlights(feedback.scores);
  const title = best ? `Work on ${best.priority.criterion.toLowerCase()} next${best.strength ? `. Your strongest area was ${best.strength.criterion.toLowerCase()}` : ""}` : answers ? "You stopped before the part that is scored" : "This interview has no score, because no answer was given";
  return (
    <>
      <PageHeader
        title={title}
        lead={view.title}
        actions={
          <>
            <StartButton scriptId={results.scriptId} applicationId={results.applicationId} label="Practise again" />
            <Button asChild variant="secondary">
              <Link href="/interview">All interviews</Link>
            </Button>
          </>
        }
      />
      {feedback && best && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {best.strength && <Highlight heading={best.strength.score >= 3 ? "Strength" : "Best part so far"} score={best.strength} text={best.strength.comment} />}
            <Highlight heading="Fix this first" score={best.priority} text={best.priority.nextStep} />
          </div>
          <Exhibit
            title={`${feedback.overall.toFixed(1)} out of 5${stoppedEarly ? ` so far: you stopped at step ${view.step + 1} of ${view.steps.length}` : " overall"}`}
            actions={<EngineBadge engine={feedback.engine} model={feedback.model} />}
            source={`${plural(answers, "message")} from you in this interview.${feedback.engine === "rules" ? ` The overall score is the average of ${plural(feedback.scores.length, "area")}.` : ""}`}
            flush
          >
            <ul className="divide-y divide-border">
              {feedback.scores.map((s) => (
                <Score key={s.criterion} score={s} />
              ))}
              {notReached.length > 0 && (
                <li className="px-4 py-4 text-sm text-text-muted lg:px-6">Not scored, because you did not get to it or the feedback left it out: {notReached.join(", ")}.</li>
              )}
            </ul>
          </Exhibit>
          <Exhibit title="What this feedback cannot tell you">
            <div className="flex max-w-prose flex-col gap-3 text-sm">
              <p>{feedback.engine === "ai" ? "An AI model wrote this feedback. It can misread an answer, so check each point against what you said." : results.limits}</p>
              {aiStatus() === "ready" ? <AIFeedbackButton sessionId={view.id} again={feedback.engine === "ai"} /> : <p className="text-text-muted">AI feedback is not configured.</p>}
            </div>
          </Exhibit>
        </>
      )}
      {modelAnswer.length > 0 && (
        <Exhibit title="Compare with the model answer" source={results.provenance}>
          <p className="max-w-prose pb-4 text-sm text-text-muted">This is one good answer, not the only one. Read it next to your own words below.</p>
          <dl className="grid max-w-4xl gap-x-6 gap-y-4 text-sm md:grid-cols-[12rem_minmax(0,1fr)]">
            {modelAnswer.map(({ heading, body }) => (
              <div key={heading} className="flex flex-col gap-1 md:contents">
                <dt className="font-semibold">{heading}</dt>
                <dd>{body}</dd>
              </div>
            ))}
          </dl>
        </Exhibit>
      )}
      <Exhibit title="Your interview">
        {answers === 0 ? <EmptyState title="You did not answer anything in this interview" /> : <Transcript turns={view.turns} exhibits={view.exhibits} inlineExhibits="always" />}
      </Exhibit>
    </>
  );
}

function Highlight({ heading, score, text }: { heading: string; score: RubricScore; text: string }) {
  return (
    <section className="rounded-lg border border-border bg-surface px-4 py-4 lg:px-6">
      <h2 className="text-base font-semibold">
        {heading}: {score.criterion.toLowerCase()}
      </h2>
      <p className="pt-1 text-sm">{text}</p>
    </section>
  );
}

function Score({ score }: { score: RubricScore }) {
  return (
    <li className="grid gap-2 px-4 py-4 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-6 lg:px-6">
      <div className="flex flex-col gap-1.5">
        <h3 className="font-semibold">{score.criterion}</h3>
        <p className="text-sm">
          <strong className="tabular-nums">{score.score}</strong> out of 5
        </p>
        <div aria-hidden className="h-2 max-w-40 rounded-sm bg-border">
          <div className="h-2 rounded-sm bg-accent" style={{ width: `${(score.score / 5) * 100}%` }} />
        </div>
      </div>
      <div className="flex max-w-prose min-w-0 flex-col gap-2 text-sm">
        <p>{score.comment}</p>
        {score.quote && (
          <blockquote className="border-l-4 border-border pl-3 text-text-muted">
            <p className="break-words">“{score.quote}”</p>
            {score.turn !== null && (
              <a href={`#turn-${score.turn}`} className="inline-flex min-h-11 items-center font-semibold text-accent-strong hover:underline lg:min-h-0">
                See this answer
              </a>
            )}
          </blockquote>
        )}
        <p>
          <strong>Next step:</strong> {score.nextStep}
        </p>
      </div>
    </li>
  );
}
