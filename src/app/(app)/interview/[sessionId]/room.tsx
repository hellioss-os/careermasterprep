"use client";
import { Lightbulb, Table2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { Notice, PageHeader } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { HINT_REQUEST } from "@/lib/interview/hint";
import { cn, plural } from "@/lib/utils";
import { finishInterview, sendAnswer } from "@/server/interview/actions";
import type { SessionView } from "@/server/interview/sessions";
import { Stopwatch } from "../stopwatch";
import { DataExhibit } from "./data-exhibit";
import { Dictate } from "./dictate";
import { Transcript } from "./transcript";

const draftKey = (id: string) => `masterprep:draft:${id}`;

export function Room({ initial, provenance }: { initial: SessionView; provenance: string }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const seen = useRef(1);
  const last = view.turns.at(-1)!.position;
  const answered = view.turns.filter((t) => t.role === "candidate").length;

  const write = useCallback(
    (text: string) => {
      if (box.current) box.current.value = text;
      if (text) sessionStorage.setItem(draftKey(initial.id), text);
      else sessionStorage.removeItem(draftKey(initial.id));
    },
    [initial.id],
  );
  // An unsent draft survives a refresh in this tab.
  useEffect(() => {
    const draft = sessionStorage.getItem(draftKey(initial.id));
    if (draft && box.current && !box.current.value) box.current.value = draft;
  }, [initial.id]);
  // Bring the newest exchange into view, also when a session is resumed.
  useEffect(() => {
    if (view.turns.length <= seen.current) return;
    seen.current = view.turns.length;
    const lastAnswer = view.turns.findLast((t) => t.role === "candidate");
    if (lastAnswer) document.getElementById(`turn-${lastAnswer.position}`)?.scrollIntoView({ block: "start" });
  }, [view.turns]);

  const sent = useRef("");
  const send = useAction(sendAnswer, (result) => {
    setView(result.view);
    if (!result.saved) setProblem("This interview moved on in another tab, so your answer was not sent. Your text is still in the box.");
    // Anything typed while the answer was on its way is the start of the next one.
    else if (sent.current !== HINT_REQUEST && box.current?.value === sent.current) write("");
  });
  const finish = useAction(finishInterview, () => router.refresh());
  const submit = (content: string) => {
    if (send.pending) return;
    setProblem(null);
    if (!content.trim()) {
      setProblem("Write an answer first.");
      box.current?.focus();
      return;
    }
    sent.current = content;
    send.run({ sessionId: view.id, after: last, content });
  };
  const error = problem ?? send.fieldErrors.content?.[0] ?? send.error ?? finish.error;
  const newestFirst = [...view.exhibits].reverse();

  return (
    <>
      <PageHeader
        title={view.title}
        lead={
          <div className="flex flex-col gap-2 text-sm">
            <p>{provenance}</p>
            <p className="flex flex-wrap items-center gap-2">
              <EngineBadge engine="rules" />
              The interviewer follows a fixed script. No AI is used.
            </p>
          </div>
        }
        actions={view.active && <FinishDialog answered={answered} pending={finish.pending} sending={send.pending} onFinish={() => finish.run({ sessionId: view.id })} />}
      />
      <div className={cn("grid gap-6", view.kind === "case" ? "lg:grid-cols-[minmax(0,1fr)_26rem]" : "lg:grid-cols-[minmax(0,1fr)_16rem]")}>
        <div className="flex min-w-0 flex-col gap-4 max-lg:order-2">
          <div role="log" aria-label="Interview" className="rounded-lg border border-border bg-surface p-4 lg:p-6">
            <Transcript turns={view.turns} exhibits={view.exhibits} inlineExhibits="mobile" />
          </div>
          {view.active ? (
            <form
              method="post"
              className="sticky bottom-14 z-20 -mx-4 flex flex-col gap-2 border-t border-border bg-surface px-4 py-3 lg:bottom-0 lg:mx-0 lg:rounded-lg lg:border"
              onSubmit={(e) => {
                e.preventDefault();
                submit(box.current?.value ?? "");
              }}
            >
              <Field label="Your answer" error={error}>
                <Textarea
                  ref={box}
                  rows={2}
                  maxLength={4000}
                  className="max-h-60 min-h-16 resize-y lg:min-h-20"
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      submit(e.currentTarget.value);
                    }
                  }}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" pending={send.pending}>
                  {send.pending ? "Sending…" : "Send"}
                </Button>
                <Button variant="secondary" size="sm" disabled={send.pending} onClick={() => submit(HINT_REQUEST)}>
                  <Lightbulb aria-hidden />
                  Hint
                </Button>
                <Dictate disabled={send.pending} onProblem={setProblem} onText={(text) => write([box.current?.value.trimEnd(), text].filter(Boolean).join(" "))} />
                {view.exhibits.length > 0 && (
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="secondary" size="sm" className="lg:hidden">
                        <Table2 aria-hidden />
                        Data
                      </Button>
                    </DialogTrigger>
                    <DialogContent title="Data so far">
                      {newestFirst.map((e) => (
                        <DataExhibit key={e.id} exhibit={e} />
                      ))}
                    </DialogContent>
                  </Dialog>
                )}
                <p className="ml-auto hidden text-xs text-text-muted lg:block">Ctrl + Enter also sends. Hints lower your score a little.</p>
              </div>
            </form>
          ) : (
            <Notice tone="success" title="This interview is finished">
              <Button className="mt-2" onClick={() => router.refresh()}>
                Read your feedback
              </Button>
            </Notice>
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-4 max-lg:order-1 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
          <Steps view={view} />
          <div className="hidden flex-col gap-4 lg:flex">
            {newestFirst.map((e) => (
              <DataExhibit key={e.id} exhibit={e} />
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}

function Steps({ view }: { view: SessionView }) {
  return (
    <section aria-label="Progress" className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-sm">
          Step {view.step + 1} of {view.steps.length}: <strong>{view.steps[view.step]}</strong>
        </p>
        {view.active && <Stopwatch label="Timer" />}
      </div>
      <ol className="flex gap-1">
        {view.steps.map((label, i) => (
          <li key={label} aria-current={i === view.step ? "step" : undefined} className={cn("h-2 flex-1 rounded-sm", i < view.step || !view.active ? "bg-accent" : i === view.step ? "bg-nav" : "bg-border")}>
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ol>
      <p className={cn("text-xs text-text-muted", view.hintsUsed === 0 && "max-lg:hidden")}>
        Plan about {view.minutes} minutes in total.{view.hintsUsed > 0 && ` ${plural(view.hintsUsed, "hint")} used.`}
      </p>
    </section>
  );
}

function FinishDialog({ answered, pending, sending, onFinish }: { answered: number; pending: boolean; sending: boolean; onFinish: () => void }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {/* Not while an answer is on its way, or it would be left out. */}
        <Button variant="secondary" disabled={sending}>
          Finish early
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Finish this interview now?"
        description={answered ? "You will get feedback on the parts you answered. You cannot add answers afterwards." : "You have not answered anything yet, so there will be no score. You cannot add answers afterwards."}
      >
        <div className="flex flex-wrap gap-2">
          <Button pending={pending} onClick={onFinish}>
            {pending ? "Finishing…" : "Finish the interview"}
          </Button>
          <DialogClose asChild>
            <Button variant="secondary">Keep going</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
