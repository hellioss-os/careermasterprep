import type { RubricScore } from "@/lib/domain/interview";
import { isMet, sentences, spokenOn, wordCount } from "./engine";
import { parseAmounts } from "./numbers";
import type { CandidateTurn, Check, PracticeState, Script } from "./script";

export type Feedback = { overall: number; summary: string; scores: RubricScore[]; notReached: string[] };

export const COMMUNICATION = "Communication";
const COMMUNICATION_DESCRIPTION = "Answers are long enough to follow, short enough to hold attention, and signposted.";

type Seen = { check: Check; stepLabel: string; at: CandidateTurn | null; prompted: boolean; firstTurn: CandidateTurn | null };

export const criteriaOf = (script: Script) => [
  ...script.criteria.map(({ name, description }) => ({ name, description })),
  ...(script.scoreCommunication ? [{ name: COMMUNICATION, description: COMMUNICATION_DESCRIPTION }] : []),
];

/** Words copied exactly from the answer, cut at a word so they stay a true quotation. */
export function quoteFrom(text: string, find?: (sentence: string) => boolean): string {
  const all = sentences(text);
  const chosen = (find && all.find(find)) ?? all[0] ?? text.trim();
  if (chosen.length <= 240) return chosen;
  return chosen.slice(0, 240).replace(/\s+\S*$/, "");
}

/** Null when the candidate gave no answer to score. */
export function scoreInterview(script: Script, state: Pick<PracticeState, "log">, turns: CandidateTurn[]): Feedback | null {
  const steps = script.steps.map((step, index) => {
    const spoken = spokenOn(index, state.log, turns);
    const seen = step.checks.map((check): Seen => {
      const hit = spoken.findIndex((_, i) => isMet(check, spoken.slice(0, i + 1).map((t) => t.content).join("\n")));
      return { check, stepLabel: step.label, at: spoken[hit] ?? null, prompted: spoken[hit]?.prompted ?? false, firstTurn: spoken[0] ?? null };
    });
    return { step, spoken, seen, reached: state.log.some((e) => e.step === index && e.kind !== "hint") };
  });
  if (steps.every((s) => s.spoken.length === 0)) return null;

  const scores: RubricScore[] = [];
  const notReached: string[] = [];
  for (const criterion of script.criteria) {
    const seen = steps
      .filter((s) => s.reached)
      .flatMap((s) => s.seen.filter((c) => criterion.checks.some((ref) => ref.check === c.check.id && (ref.step === "*" || ref.step === s.step.id))));
    if (seen.length === 0 || (criterion.needs && !steps.some((s) => s.reached && s.step.id === criterion.needs))) {
      notReached.push(criterion.name);
      continue;
    }
    scores.push(scoreChecks(criterion.name, seen, criterion.enough ?? seen.length, criterion.stretch));
  }
  if (script.scoreCommunication) {
    const answers = steps.filter((s) => !s.step.questionsOnly).flatMap((s) => s.spoken);
    if (answers.length) scores.push(scoreCommunication(answers));
    else notReached.push(COMMUNICATION);
  }
  if (scores.length === 0) return null;
  const overall = Math.round((scores.reduce((sum, s) => sum + s.score, 0) / scores.length) * 10) / 10;
  return { overall, scores, notReached, summary: summarise(scores, notReached) };
}

const toHalf = (n: number) => Math.min(5, Math.max(1, Math.round(n * 2) / 2));

function scoreChecks(criterion: string, seen: Seen[], enough: number, stretch: string): RubricScore {
  const met = seen.filter((s) => s.at);
  const missed = seen.filter((s) => !s.at);
  // Reached only after a follow-up or a hint: worth less than reaching it alone.
  const points = met.reduce((sum, s) => sum + (s.prompted ? 0.6 : 1), 0);
  const score = toHalf(1 + 4 * Math.min(1, points / Math.min(enough, seen.length)));
  // A low score points at an answer that lacked something, a high one at an answer that had it.
  const gap = missed.find((s) => s.firstTurn);
  const cited = score < 3 ? (gap ?? met[0]) : (met[0] ?? gap);
  const turn = cited?.at ?? cited?.firstTurn ?? null;
  return {
    criterion,
    score,
    comment: describe(seen),
    turn: turn?.position ?? null,
    quote: turn ? quoteFrom(turn.content, cited?.at ? (s) => isMet(cited.check, s) : undefined) : "",
    nextStep: missed[0] ? missed[0].check.advice : (met.find((s) => s.prompted)?.check.advice ?? stretch),
  };
}

function describe(seen: Seen[]): string {
  const byLabel = Map.groupBy(seen, (s) => s.check.label);
  if ([...byLabel.values()].some((group) => group.length > 1)) {
    const lines = [...byLabel].map(([label, group]) => {
      const missed = group.filter((s) => !s.at).map((s) => s.stepLabel.toLowerCase());
      return `${upperFirst(label)}: ${group.length - missed.length} of ${group.length} answers.${missed.length && missed.length < group.length ? ` Not seen in ${list(missed)}.` : ""}`;
    });
    return lines.join(" ").slice(0, 600);
  }
  const alone = seen.filter((s) => s.at && !s.prompted).map((s) => s.check.label);
  const helped = seen.filter((s) => s.at && s.prompted).map((s) => s.check.label);
  const missed = seen.filter((s) => !s.at).map((s) => s.check.label);
  return [
    alone.length && `Seen without help: ${list(alone)}.`,
    helped.length && `Seen after a follow-up or hint: ${list(helped)}.`,
    missed.length && `Not seen: ${list(missed)}.`,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 600);
}

const SIGNPOST = /\b(first(ly)?|second(ly)?|third(ly)?|finally|to (sum up|summari[sz]e)|in short|overall|my (recommendation|answer) is|there are (two|three|four|five|\d)|next|because|so)\b|^\s*(\d[.)]|[-*•])\s/im;

function scoreCommunication(spoken: CandidateTurn[]): RubricScore {
  // A bare calculation or a question may be short.
  const answers = spoken.filter((t) => !t.content.trim().endsWith("?") && !(wordCount(t.content) < 15 && parseAmounts(t.content).length));
  const judged = answers.length ? answers : spoken;
  const short = judged.filter((t) => wordCount(t.content) < 15);
  const long = judged.filter((t) => wordCount(t.content) > 200);
  const signposted = judged.filter((t) => SIGNPOST.test(t.content));
  const good = judged.length - short.length - long.length;
  const cited = signposted.find((t) => !short.includes(t)) ?? short[0] ?? long[0] ?? judged[0]!;
  const share = (n: number) => n / judged.length;
  return {
    criterion: COMMUNICATION,
    score: toHalf(1 + 2.5 * share(good) + 1.5 * share(signposted.length)),
    comment: `${good} of ${judged.length} answers had a length that is easy to follow, between 15 and 200 words. ${signposted.length} of ${judged.length} used words that show the order or the reason, such as “first” or “because”.`,
    turn: cited.position,
    quote: quoteFrom(cited.content, (s) => SIGNPOST.test(s)),
    nextStep: long.length
      ? "Cut your longest answer to under 200 words. Give the answer first and the detail after it."
      : short.length > good
        ? "Give your answer in one sentence, and then add the reason in a second one."
        : share(signposted.length) < 0.6
          ? "Number your points out loud: say how many there are, and then take them one by one."
          : "Start each answer with the conclusion and then give your reasons.",
  };
}

/** The best score and the one to work on, never the same one. */
export function highlights(scores: RubricScore[]): { strength: RubricScore | null; priority: RubricScore } {
  const strength = scores.reduce((best, s) => (s.score > best.score ? s : best));
  const rest = scores.filter((s) => s !== strength);
  if (rest.length === 0) return { strength: null, priority: strength };
  return { strength, priority: rest.reduce((worst, s) => (s.score < worst.score ? s : worst)) };
}

function summarise(scores: RubricScore[], notReached: string[]): string {
  const { strength, priority } = highlights(scores);
  const basis = notReached.length ? ` You finished early, so there is no score for ${list(notReached.map((n) => n.toLowerCase()))}.` : "";
  return `${strength ? `Strongest on ${strength.criterion.toLowerCase()}. ` : ""}Work on ${priority.criterion.toLowerCase()} next.${basis}`;
}

const upperFirst = (s: string) => s.replace(/^[a-z]/, (c) => c.toUpperCase());
const list = (items: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(items);
