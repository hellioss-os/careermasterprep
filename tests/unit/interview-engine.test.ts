import { describe, expect, it } from "vitest";
import { behavioural } from "@/content/interview/behavioural";
import { renyahRaya } from "@/content/interview/renyah-raya";
import { respond, startInterview } from "@/lib/interview/engine";
import { HINT_REQUEST } from "@/lib/interview/hint";
import type { CandidateTurn, Script } from "@/lib/interview/script";

/** Plays messages through the engine and keeps the transcript, as the server does. */
function play(script: Script, messages: string[]) {
  const start = startInterview(script);
  let state = start.state;
  let position = start.replies.length;
  let completed = false;
  const candidate: CandidateTurn[] = [];
  let replies = start.replies;
  const all = [...start.replies];
  for (const content of messages) {
    const turn = { position, content };
    const out = respond(script, state, candidate, turn);
    candidate.push(turn);
    ({ state, replies, completed } = out);
    all.push(...replies);
    position += 1 + replies.length;
  }
  return { state, replies, completed, all, text: replies.map((r) => r.content).join("\n"), step: script.steps[state.step]!.id, candidate };
}

const toFirstExhibit = ["I am ready.", "I would look at price and volume, then costs, then the channel mix and competitors."];
const toAnalysis = [...toFirstExhibit, "Profit fell while sales grew. Trade spend grew fastest. I want to split it by channel."];
const toSecond = [...toAnalysis, "Minimarkets. 42 million packs x 5,000 x 10% = Rp 21 billion."];
const toLast = [...toSecond, "Weekly price cuts lose 10.8 billion a year. Multi-buy loses a little and displays pay back."];

describe("case interview rules", () => {
  it.each([
    ["What is the owner's target?", "Rp 50 billion"],
    ["By when do they want to fix it?", "within two years"],
    ["How do they sell the crisps?", "three channels"],
    ["Which channels do they use?", "three channels"],
    ["Has the pricing changed?", "Rp 5,000"],
    ["Do we know anything about competitors?", "larger rival"],
  ])("answers %s", (question, expected) => {
    const { text, step } = play(renyahRaya, [question]);
    expect(text).toContain(expected);
    expect(step).toBe("opening");
  });

  it("answers several questions at once and says what it does not have", () => {
    const { text } = play(renyahRaya, ["What is the target? What products do they make? How many employees do they have?"]);
    expect(text).toContain("Rp 50 billion");
    expect(text).toContain("tempeh");
    expect(text).toContain("We do not have data on the rest");
  });

  it("is honest about data that does not exist", () => {
    expect(play(renyahRaya, ["What is the staff turnover?"]).text).toContain("We do not have that");
  });

  it("holds the figures back until there is a structure", () => {
    const { text, state } = play(renyahRaya, ["Can I see costs and profit by year?"]);
    expect(text).toContain("Set out your approach first");
    expect(state.disclosedExhibits).toEqual([]);
  });

  it("shows the first exhibit only after a structure", () => {
    const { replies, step, state } = play(renyahRaya, toFirstExhibit);
    expect(step).toBe("first-exhibit");
    expect(replies.map((r) => r.exhibitId)).toEqual(["profit-statement"]);
    expect(state.disclosedExhibits).toEqual(["profit-statement"]);
  });

  it("hears a full approach given straight away", () => {
    expect(play(renyahRaya, ["I would split profit into revenue, meaning price and volume, and costs, and then check the channel mix."]).step).toBe("first-exhibit");
  });

  it.each(["Can we split this by channel?", "Do we have trade spend per retailer", "Could you show me minimarkets separately?"])("lets %s earn the channel exhibit", (question) => {
    const { state, all } = play(renyahRaya, [...toFirstExhibit, question]);
    expect(state.disclosedExhibits).toContain("channel-split");
    expect(all.filter((r) => r.exhibitId === "channel-split")).toHaveLength(1);
  });

  it("does not show an exhibit twice", () => {
    const { all } = play(renyahRaya, [...toFirstExhibit, "Can we split this by channel?", "Profit fell while sales grew, and trade spend grew fastest."]);
    expect(all.filter((r) => r.exhibitId === "channel-split")).toHaveLength(1);
  });

  it("lets a question about promotions earn that exhibit early", () => {
    expect(play(renyahRaya, [...toAnalysis, "What is inside the trade spend?"]).state.disclosedExhibits).toContain("promotions");
  });

  it("points to a wrong calculation without giving the answer", () => {
    const { text, step } = play(renyahRaya, [...toAnalysis, "Minimarkets, and I get Rp 63 billion."]);
    expect(step).toBe("analysis");
    expect(text).toContain("I get a different figure");
    expect(text).not.toContain("21");
  });

  it("asks for the number when there is none", () => {
    expect(play(renyahRaya, [...toAnalysis, "It is clearly the minimarkets because their rate went up."]).text).toContain("What is that in rupiah?");
  });

  it("moves on after a limited number of follow-ups", () => {
    const stuck = play(renyahRaya, [...toAnalysis, "not sure", "hmm", "no idea at all really"]);
    expect(stuck.step).toBe("second-exhibit");
    expect(stuck.text).toContain("Rp 21 billion");
  });

  it("gives hints in order, records them, and then runs out", () => {
    const { all, state } = play(renyahRaya, [...toFirstExhibit, HINT_REQUEST, "give me another hint", HINT_REQUEST]);
    expect(all.at(-3)!.content).toContain("Packs grew");
    expect(all.at(-2)!.content).toContain("every type of shop");
    expect(all.at(-1)!.content).toContain("no more hints");
    expect(state.log.filter((e) => e.kind === "hint")).toHaveLength(3);
  });

  it("skips on request", () => {
    expect(play(renyahRaya, ["I am ready.", "skip"]).step).toBe("first-exhibit");
  });

  it("stops answering questions after a while", () => {
    expect(play(renyahRaya, [...toAnalysis, ...Array(8).fill("How many staff are there?")]).text).toContain("used our time for questions");
  });

  it("finishes after a recommendation", () => {
    const answer = "Stop the weekly price cuts in minimarkets. That is worth Rp 12 billion with the multi-buy offer. The risk is losing shelf space, so pilot it in one region next quarter.";
    const { completed, text } = play(renyahRaya, [...toLast, answer]);
    expect(completed).toBe(true);
    expect(text).toContain("end of the case");
  });

  it("always ends, even with empty answers only", () => {
    let n = 1;
    while (n < 30 && !play(renyahRaya, Array(n).fill("...")).completed) n++;
    expect(n).toBeLessThanOrEqual(20);
  });
});

const FULL =
  "During my second year I led a committee for a student fair. Some members did not want to call sponsors, so I split the list and called the first ten myself. As a result we raised Rp 40 million. I learned to show the way first, and I persuaded the team.";

describe("behavioural interview rules", () => {
  it("has six questions and one follow-up at most for each", () => {
    expect(behavioural.steps).toHaveLength(6);
    expect(behavioural.steps.every((s) => s.maxFollowUps === 1)).toBe(true);
    expect(play(behavioural, Array(12).fill("I am not certain about this one.")).completed).toBe(true);
  });
  it("moves straight on when all STAR parts are there", () => {
    expect(play(behavioural, [FULL]).step).toBe("conflict");
  });
  it.each([
    ["action", FULL.replace("I led a committee", "there was a committee").replace("I split the list and called the first ten myself", "it was hard").replace("I persuaded the team", "so did others"), "What did you say or do"],
    ["result", "During my second year I led a committee of 10 people who disagreed. I called each member and listened. I learned a lot.", "what happened in the end"],
    ["reflection", "During my second year I led a committee. I called 10 sponsors and as a result we raised Rp 40 million.", "What did you take from that"],
  ])("asks about a missing %s", (_, answer, expected) => {
    const { text, step } = play(behavioural, [answer]);
    expect(step).toBe("leadership");
    expect(text).toContain(expected);
  });
});
