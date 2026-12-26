import { describe, expect, it } from "vitest";
import { behavioural } from "@/content/interview/behavioural";
import { renyahRaya } from "@/content/interview/renyah-raya";
import { rubricScoreSchema } from "@/lib/domain/interview";
import { respond, startInterview } from "@/lib/interview/engine";
import { highlights, quoteFrom, scoreInterview } from "@/lib/interview/feedback";
import { HINT_REQUEST } from "@/lib/interview/hint";
import type { CandidateTurn, Script } from "@/lib/interview/script";

function feedbackFor(script: Script, messages: string[]) {
  const start = startInterview(script);
  let state = start.state;
  let position = 1;
  const said: CandidateTurn[] = [];
  for (const content of messages) {
    const turn = { position, content };
    const out = respond(script, state, said, turn);
    said.push(turn);
    state = out.state;
    position += 1 + out.replies.length;
  }
  return { feedback: scoreInterview(script, state, said), said };
}

const GOOD_CASE = [
  "What is the owner's goal and by when? What products do they sell and through which channels?",
  "I am ready.",
  "First, revenue: price and volume. Second, costs, both fixed and per pack. Third, the channel mix and discounts to shops. Finally, I would check what competitors did in the market.",
  "Profit fell by almost half while sales grew 11%. Trade spend grew by 60%, so it is the main cause. I want to split it by channel because shops may get different deals.",
  "Minimarkets explain it, because their rate rose from 20% to 30%. 42 million packs times Rp 5,000 times 10% is Rp 21 billion.",
  "Weekly price cuts earn 9 billion and cost 19.8 billion, so stopping them adds Rp 10.8 billion. The multi-buy offer also loses a little, and displays pay for themselves.",
  "My recommendation is to stop the price cuts and the multi-buy offer. That adds Rp 12 billion and takes profit to Rp 42 billion. The main risk is losing shelf space to the rival. As a next step, I would pilot it in one region next quarter.",
];
const score = (f: ReturnType<typeof feedbackFor>, name: string) => f.feedback!.scores.find((s) => s.criterion === name)!;

describe("rule-based feedback", () => {
  it("gives full marks for a complete case and quotes the candidate's own words", () => {
    const result = feedbackFor(renyahRaya, GOOD_CASE);
    expect(result.feedback!.notReached).toEqual([]);
    expect(result.feedback!.scores.map((s) => [s.criterion, s.score])).toEqual([["Structure", 5], ["Analysis", 5], ["Numbers", 5], ["Recommendation", 5], ["Communication", 5]]);
    for (const s of result.feedback!.scores) {
      expect(rubricScoreSchema.safeParse(s).success).toBe(true);
      expect(s.nextStep).not.toBe("");
      expect(result.said.find((t) => t.position === s.turn)!.content).toContain(s.quote);
      expect(s.quote).not.toBe("");
    }
    expect(score(result, "Numbers").quote).toContain("21 billion");
  });

  it("scores a wrong calculation lower and says which one", () => {
    const answers = [...GOOD_CASE];
    answers[4] = "Minimarkets, about Rp 63 billion.";
    answers.splice(5, 0, "Still Rp 63 billion.", "I am sure it is Rp 63 billion.");
    const numbers = score(feedbackFor(renyahRaya, answers), "Numbers");
    expect(numbers.score).toBe(3);
    expect(numbers.comment).toContain("Not seen: the cost of the higher trade spend");
  });

  it("gives less for what came after a hint", () => {
    const answers = [...GOOD_CASE];
    answers.splice(4, 0, HINT_REQUEST);
    const numbers = score(feedbackFor(renyahRaya, answers), "Numbers");
    expect(numbers.score).toBeLessThan(5);
    expect(numbers.comment).toContain("after a follow-up or hint: the cost of the higher trade spend");
  });

  it("does not score what was not reached", () => {
    const { feedback } = feedbackFor(renyahRaya, GOOD_CASE.slice(0, 3));
    expect(feedback!.scores.map((s) => s.criterion)).toEqual(["Structure", "Communication"]);
    expect(feedback!.notReached).toEqual(["Analysis", "Numbers", "Recommendation"]);
    expect(feedback!.summary).toContain("You finished early, so there is no score for analysis, numbers and recommendation.");
  });

  it("gives no score without an answer", () => {
    expect(feedbackFor(renyahRaya, []).feedback).toBeNull();
    expect(feedbackFor(renyahRaya, ["skip", "skip", HINT_REQUEST]).feedback).toBeNull();
  });

  it("notices we instead of I, and results without a number", () => {
    const we = "During my second year we ran a student fair as a team. We called sponsors and we split the work, and I helped. In the end it went well. I learned to plan early.";
    const { feedback } = feedbackFor(behavioural, Array(12).fill(we));
    const by = (name: string) => feedback!.scores.find((s) => s.criterion === name)!;
    expect(by("Situation").score).toBe(5);
    expect(by("Action").comment).toContain("“I” more often than “we”: 0 of");
    expect(by("Result with evidence").comment).toContain("Evidence for the result, such as a number: 0 of 5 answers");
    expect(by("Result with evidence").nextStep).toContain("number");
  });

  it("names one strength and a different priority", () => {
    const { strength, priority } = highlights(feedbackFor(renyahRaya, GOOD_CASE).feedback!.scores);
    expect(strength).not.toBeNull();
    expect(priority).not.toBe(strength);
  });

  it("cuts a long quotation at a word and keeps it exact", () => {
    const text = "word ".repeat(200).trim();
    const quote = quoteFrom(text);
    expect(quote.length).toBeLessThanOrEqual(240);
    expect(text).toContain(quote);
    expect(quote.endsWith("word")).toBe(true);
  });
});
