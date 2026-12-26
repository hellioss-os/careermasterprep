import { findTarget, parseAmounts } from "./numbers";
import type { CandidateTurn, Check, Fact, LogEntry, PracticeState, Script } from "./script";

export type Reply = { content: string; exhibitId: string | null };
export type Outcome = { state: PracticeState; replies: Reply[]; completed: boolean };

const MAX_QUESTIONS_PER_STEP = 8;

const isHintRequest = (text: string) => wordCount(text) <= 12 && /\b(hint|clue)\b/i.test(text);
const isSkip = (text: string) => wordCount(text) <= 8 && /^\W*(please )?(skip|pass|move on|next( question)?|let'?s move on|can we move on)\b/i.test(text);
const isReady = (text: string) =>
  /\b(ready|no (more|other|further)?\s?questions?|nothing else|that'?s (all|it)|that is (all|it)|move on|go ahead|proceed|all clear|let'?s (start|go|begin))\b/i.test(text) ||
  /^\W*no(pe)?\b/i.test(text);
const REQUEST = /\b((can|could|may|might) (i|we|you)( please)? (see|have|get|know|ask|look|tell|share|show|give)|do (we|you) (have|know)|(i'?d|i would|i) (like|want|need) to (see|know|ask|look|get|understand)|show me|tell me|give me|is there (any )?(data|information))\b/i;

export const wordCount = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’%.,-]*/gu)?.length ?? 0;
export const sentences = (text: string) => text.match(/[^.?!\n]+(?:\.(?=\d)[^.?!\n]+)*[.?!]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];

export const isMet = (check: Check, text: string): boolean =>
  Boolean(check.any?.some((p) => p.test(text)) || (check.target && findTarget(text, check.target)) || check.test?.(text));

/** What the candidate said on a step, hints and skips left out. */
export function spokenOn(step: number, log: LogEntry[], turns: CandidateTurn[]): (CandidateTurn & { prompted: boolean })[] {
  const said = new Map(turns.map((t) => [t.position, t.content]));
  return log
    .filter((e) => e.step === step && (e.kind === "answer" || e.kind === "question") && said.has(e.position))
    .map((e) => ({ position: e.position, content: said.get(e.position)!, prompted: e.prompted }));
}

export function startInterview(script: Script): { state: PracticeState; replies: Reply[] } {
  const first = script.steps[0]!;
  return {
    state: { step: 0, disclosedExhibits: first.exhibitId ? [first.exhibitId] : [], followUps: 0, hints: 0, log: [] },
    replies: [{ content: `${script.intro}\n\n${first.prompt}`, exhibitId: first.exhibitId ?? null }],
  };
}

function factsFor(script: Script, step: number, question: string): Fact[] {
  const fits = script.facts.filter((f) => step >= (f.from ?? 0) && step <= (f.to ?? Infinity) && f.ask.some((p) => p.test(question)));
  const specific = fits.filter((f) => !f.fallback);
  return specific.length ? specific : fits;
}

/** Fixed rules only. An AI interviewer would replace this function and be given only what is in `disclosedExhibits` and answered facts. */
export function respond(script: Script, before: PracticeState, earlier: CandidateTurn[], turn: CandidateTurn): Outcome {
  let state: PracticeState = { ...before, disclosedExhibits: [...before.disclosedExhibits], log: [...before.log] };
  const step = script.steps[state.step]!;
  const message = turn.content;
  const record = (kind: LogEntry["kind"]) =>
    state.log.push({ position: turn.position, step: state.step, kind, prompted: state.followUps > 0 || state.hints > 0 });
  const say = (content: string): Outcome => ({ state, replies: [{ content, exhibitId: null }], completed: false });

  if (isHintRequest(message)) {
    record("hint");
    const hint = step.hints[state.hints];
    if (!hint) return say("I have no more hints for this part. Give me your best answer and we will carry on.");
    state.hints += 1;
    return say(`Here is a hint. ${hint}`);
  }
  if (isSkip(message)) {
    record("skip");
    return advance(step.movedOn, []);
  }

  const parts = sentences(message);
  const asked = parts.filter((s) => s.endsWith("?") || REQUEST.test(s));
  const stated = parts.filter((s) => !asked.includes(s)).join(" ");
  const onlyAsking = asked.length > 0 && wordCount(stated) < 12;
  const { given, unknown } = answerQuestions();

  if (onlyAsking) {
    record("question");
    const count = state.log.filter((e) => e.step === state.step && e.kind === "question").length;
    if (step.questionsOnly) {
      return { state, completed: false, replies: [...given, ...unknown, { content: "Is there anything else you want to know, or are you ready to set out your approach?", exhibitId: null }] };
    }
    if (passed()) return advance(step.passed, given);
    if (count >= MAX_QUESTIONS_PER_STEP) return say("We have used our time for questions on this part. Please give me your answer with what you have.");
    return { state, completed: false, replies: [...given, ...unknown] };
  }

  if (step.questionsOnly) {
    if (wordCount(message) >= 12) {
      // Went straight to the approach: hear it as the answer to the next step.
      return respond(script, { ...state, step: state.step + 1, followUps: 0, hints: 0 }, earlier, turn);
    }
    record("answer");
    if (isReady(message) || state.followUps >= step.maxFollowUps) return advance(step.passed, given);
    state.followUps += 1;
    return say("Take a moment. Ask me anything you need to know about the company or its goal, or tell me you are ready to set out your approach.");
  }

  record("answer");
  if (passed()) return advance(step.passed, given);
  if (state.followUps >= step.maxFollowUps) return advance(step.movedOn, given);
  const followUp = wordCount(message) < 5 && parseAmounts(message).length === 0
    ? /\b(don'?t|do not|not) (know|sure)\b/i.test(message)
      ? "That is fine. Tell me how you would start, even if you are unsure, or ask for a hint."
      : "That is too short for me to follow. Tell me what you think and why."
    : nextFollowUp();
  state.followUps += 1;
  return { state, completed: false, replies: [...given, { content: followUp, exhibitId: null }] };

  function answerQuestions(): { given: Reply[]; unknown: Reply[] } {
    const found = new Map<string, Fact>();
    let unanswered = false;
    for (const question of asked) {
      const facts = factsFor(script, state.step, question);
      facts.forEach((f) => found.set(f.id, f));
      if (facts.length === 0 && !(step.questionsOnly && isReady(question)) && (onlyAsking || REQUEST.test(question))) unanswered = true;
    }
    const given = [...found.values()].map((f): Reply => {
      if (!f.exhibitId) return { content: f.answer, exhibitId: null };
      if (state.disclosedExhibits.includes(f.exhibitId)) {
        return { content: `You already have that in “${script.exhibits.find((e) => e.id === f.exhibitId)!.title}”.`, exhibitId: null };
      }
      state.disclosedExhibits.push(f.exhibitId);
      return { content: f.answer, exhibitId: f.exhibitId };
    });
    const unknown = unanswered ? [{ content: given.length ? "We do not have data on the rest of what you asked." : script.unknown, exhibitId: null }] : [];
    return { given, unknown };
  }

  function heard(): string {
    return spokenOn(state.step, state.log, [...earlier, turn]).map((t) => t.content).join("\n");
  }

  function missing(): Check[] {
    const text = heard();
    return step.checks.filter((c) => c.followUp && !isMet(c, text));
  }

  function passed(): boolean {
    const wanted = step.checks.filter((c) => c.followUp).length;
    return wanted - missing().length >= (step.enough ?? wanted);
  }

  function nextFollowUp(): string {
    const check = missing()[0]!;
    return check.wrong && parseAmounts(message).length > 0 ? check.wrong : check.followUp!;
  }

  function advance(bridge: string, replies: Reply[]): Outcome {
    const next = script.steps[state.step + 1];
    if (!next) return { state, replies: [...replies, { content: `${bridge} ${script.closing}`.trim(), exhibitId: null }], completed: true };
    const exhibitId = next.exhibitId && !state.disclosedExhibits.includes(next.exhibitId) ? next.exhibitId : null;
    state = {
      ...state,
      step: state.step + 1,
      followUps: 0,
      hints: 0,
      disclosedExhibits: exhibitId ? [...state.disclosedExhibits, exhibitId] : state.disclosedExhibits,
    };
    return { state, replies: [...replies, { content: `${bridge}\n\n${next.prompt}`.trim(), exhibitId }], completed: false };
  }
}
