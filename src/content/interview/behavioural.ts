import "server-only";
import type { Check, Script, Step } from "@/lib/interview/script";

/*
 * Original questions written for MasterPrep, chosen for entry-level consulting interviews.
 * Changing a question or the order needs a new script id: saved sessions refer to both.
 */

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

const ACTION =
  /\bi (?:\w+ly |also |then |first |personally )*(?:led|built|ran|made|took|set|wrote|spoke|chose|met|split|drew|gave|held|brought|found|kept|put|began|sat|taught|(?!wanted|needed|learned|realised|realized|believed|liked|enjoyed|hoped|studied|joined|noticed|failed|missed)\w{2,}ed)\b/i;

/** The parts of a STAR answer, in the order we ask about them when one is missing. */
function star(followUps: { action: string; result: string }): Check[] {
  return [
    {
      id: "action",
      label: "what you did yourself",
      any: [ACTION],
      followUp: followUps.action,
      advice: "Describe two or three things you did yourself, each starting with “I”: I called, I built, I decided.",
    },
    {
      id: "result",
      label: "a result",
      any: [/\b(as a result|results?|in the end|outcome|led to|which meant|increas\w+|reduc\w+|grew|won|achieved|delivered|finished|completed|saved|passed|improved|doubled|raised|on time|approved|adopted)\b/i],
      followUp: followUps.result,
      advice: "Finish the story. Say what changed because of what you did.",
    },
    {
      id: "situation",
      label: "the situation",
      any: [/\b(when (i|we|my|our)|while (i|we)|during (my|our|the|a|an)|last (year|semester|summer|month)|in (my|20\d\d)|at (my|university|school|work)|as (a|an|the) \w+|(first|second|third|final) year|semester|internship|project|competition|committee|club|society)\b/i],
      followUp: "Give me the background. Where was this, and what was your role?",
      advice: "Start with one sentence of background: where, when, your role and what was at stake.",
    },
    {
      id: "evidence",
      label: "evidence for the result, such as a number",
      test: (text) => /\d/.test(text.replace(/\b(19|20)\d\d\b/g, "")) || /\b(half|twice|doubled|tripled|a third|a quarter|two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?)\b/i.test(text),
      followUp: "How do you know it worked? Give me a number, or tell me what someone said.",
      advice: "Back the result with a number, a date met or what someone said, as long as it is true.",
    },
    {
      id: "reflection",
      label: "what you learned",
      any: [/\b(learn\w*|taught me|next time|differently|looking back|hindsight|since then|reali[sz]\w+|now i|i would (now|still|have))\b/i],
      followUp: "What did you take from that? Is there anything you would do differently?",
      advice: "Add one sentence on what you learned and how you have used it since.",
    },
    {
      id: "ownership",
      label: "“I” more often than “we”",
      test: (text) => count(text, /\bi\b/gi) > 0 && count(text, /\bi\b/gi) >= count(text, /\bwe\b/gi),
      advice: "Say “I” for your own part and “we” only for what the team did together.",
    },
  ];
}

const relevance = (words: string, topic: string): Check => ({
  id: "relevance",
  label: "an answer to the question asked",
  any: [new RegExp(`\\b(${words})\\b`, "i")],
  advice: `Use the words of the question early, so the listener hears that your story is about ${topic}.`,
});

const question = (step: Pick<Step, "id" | "label" | "goal" | "prompt" | "checks" | "hints">): Step => ({ ...step, maxFollowUps: 1, passed: "Thank you.", movedOn: "Thank you." });

const STAR_HINT = "Tell one story in four parts: the situation, what you did, the result, and what you learned. One to two minutes is enough.";

export const behavioural: Script = {
  id: "behavioural-1",
  kind: "behavioral",
  name: "Behavioural interview for entry-level consulting",
  title: "Six questions about how you lead, work with others and learn",
  minutes: 25,
  provenance: "Original questions by MasterPrep for entry-level consulting. They do not come from any firm.",
  intro: "Welcome. I will ask six questions about things you have done. For each one, pick a real example. I may ask one follow-up before we move on.",
  steps: [
    question({
      id: "leadership",
      label: "Leadership",
      goal: "Evidence of leading people without formal power.",
      prompt: "Tell me about a time you got a group of people to do something they were not keen to do at first.",
      checks: [
        ...star({ action: "What did you say or do to change their minds?", result: "And what happened in the end?" }),
        relevance("team|group|members?|people|convinc\\w+|persuad\\w+|led|leads?|leader|agree\\w*|motivat\\w+", "bringing people with you"),
      ],
      hints: [STAR_HINT, "Think of a student event, a group assignment or a part-time job where some people disagreed with a plan."],
    }),
    question({
      id: "conflict",
      label: "Teamwork under conflict",
      goal: "Evidence of handling disagreement with respect and getting to a decision.",
      prompt: "Describe a disagreement with someone you had to keep working with. How did you handle it?",
      checks: [
        ...star({ action: "What did you do yourself to settle it?", result: "How did it end, and how did you work together afterwards?" }),
        relevance("disagree\\w*|conflict\\w*|argu\\w+|tension|different (view|opinion|idea)s?|upset|clash\\w*|listen\\w*|compromis\\w+", "a real disagreement"),
      ],
      hints: [STAR_HINT, "Explain the other person's view fairly. Interviewers listen for how you talk about them."],
    }),
    question({
      id: "problem",
      label: "Problem solving",
      goal: "Evidence of breaking down an unclear problem and using facts.",
      prompt: "Tell me about a difficult problem you solved when the information you had was incomplete.",
      checks: [
        ...star({ action: "How did you work it out, step by step?", result: "Did your solution work?" }),
        relevance("problems?|analy\\w+|data|figur\\w+ out|causes?|assum\\w+|solv\\w+|solution|research\\w*|survey\\w*|information", "solving a problem"),
      ],
      hints: [STAR_HINT, "Say what you did not know, how you filled the gap, and what you assumed."],
    }),
    question({
      id: "failure",
      label: "Failure",
      goal: "Honest ownership of a failure and what changed afterwards.",
      prompt: "Tell me about something that went wrong and that was partly your responsibility.",
      checks: [
        ...star({ action: "What did you do once you saw that it was going wrong?", result: "What was the effect on the others involved?" }),
        relevance("fail\\w*|mistakes?|wrong|missed|late|my (fault|responsibility)|should have|underestimat\\w+|lost|rejected", "something that went wrong"),
      ],
      hints: [STAR_HINT, "Pick a real failure and own your part of it. Then spend half your answer on what you changed."],
    }),
    question({
      id: "initiative",
      label: "Drive",
      goal: "Evidence of setting a high goal without being told to.",
      prompt: "What have you started or improved without anyone asking you to?",
      checks: [
        ...star({ action: "What did you do first, and what came next?", result: "What is different now because of it?" }),
        relevance("start\\w*|improv\\w+|launch\\w*|creat\\w+|built|found\\w*|initiat\\w+|set up|idea", "something you started"),
      ],
      hints: [STAR_HINT, "Small is fine: a better spreadsheet for a club counts if other people used it."],
    }),
    question({
      id: "motivation",
      label: "Motivation",
      goal: "A specific, personal reason for consulting that is backed by experience.",
      prompt: "Last question. Why consulting, and what in your own experience tells you that it suits you?",
      checks: [
        {
          id: "reason",
          label: "a specific reason for consulting",
          any: [/\b(because|reason|attract\w*|appeal\w*|interest\w*|enjoy\w*|want to|drawn|excit\w+)\b/i],
          followUp: "What is it about the work itself that attracts you?",
          advice: "Name one part of the daily work you want, such as solving a new problem with a client team, instead of prestige or salary.",
        },
        {
          id: "proof",
          label: "proof from your own experience",
          any: [/\b(when i|during my|in my|my (internship|project|thesis|degree|club|team|case)|i (did|worked|spent|led|built|ran|tried|joined|took part|competed))\b/i],
          followUp: "What have you done that shows this work suits you?",
          advice: "Tie the reason to something you did, such as a project where you enjoyed this kind of work.",
        },
        relevance("consult\\w+|clients?|problems?|industr\\w+|strategy|advis\\w+|projects?", "consulting"),
      ],
      hints: ["Give two reasons at most, and one thing you have done that proves each of them."],
    }),
  ],
  facts: [],
  exhibits: [],
  unknown: "I will leave that to you. Pick whichever real example you like, and tell me the story.",
  closing: "That was my last question. You can now read your feedback.",
  criteria: [
    { name: "Situation", description: "Gives enough background to follow the story: where, when, the role and what was at stake.", checks: [{ step: "*", check: "situation" }], stretch: "Keep the background to two sentences and spend the time on what you did." },
    { name: "Action", description: "Explains what the candidate did personally, not only what the team did.", checks: [{ step: "*", check: "action" }, { step: "*", check: "ownership" }], stretch: "Add why you chose that action over another one." },
    { name: "Result with evidence", description: "States an outcome and supports it with a number or other evidence.", checks: [{ step: "*", check: "result" }, { step: "*", check: "evidence" }], stretch: "Compare the result with where things stood before you started." },
    { name: "Reflection", description: "Says what was learned and how it changed later behaviour.", checks: [{ step: "*", check: "reflection" }], stretch: "Give one later moment when you used what you learned." },
    { name: "Relevance", description: "Answers the question that was asked, with a specific link to consulting where asked.", checks: [{ step: "*", check: "relevance" }, { step: "*", check: "reason" }, { step: "*", check: "proof" }], stretch: "Open with one sentence that answers the question, and then tell the story." },
  ],
  limits:
    "These are fixed rules that look for words, numbers and answer length in English. They cannot judge whether a story is convincing, whether it is the best example you have, or how you come across. A good answer in unusual words may score too low, and the right words without a sound argument may score too high. Ask a person for that view.",
  modelAnswer: [],
};
