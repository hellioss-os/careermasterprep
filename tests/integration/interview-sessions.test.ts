import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { SCRIPTS } from "@/content/interview";
import { behavioural } from "@/content/interview/behavioural";
import { renyahRaya } from "@/content/interview/renyah-raya";
import { db, interviewFeedback, interviewSessions, interviewTurns } from "@/db";
import * as ai from "@/lib/ai";
import { HINT_REQUEST } from "@/lib/interview/hint";
import { createApplication } from "@/server/applications/core";
import { createSession, finishSession, getSessionResults, getSessionView, listSessions, requestAIFeedback, submitAnswer, type SessionView } from "@/server/interview/sessions";
import { createTestUser, describeDb } from "./helpers";

vi.mock("@/lib/ai", async (original) => ({ ...(await original<typeof ai>()), runAI: vi.fn() }));

const CASE_ANSWERS = [
  "What is the goal and by when? Which channels do they use?",
  "I am ready.",
  "First, revenue: price and volume. Second, costs. Third, the channel mix and discounts. Finally, competitors in the market.",
  "Profit fell by almost half while sales grew. Trade spend grew fastest.",
  "Can I see that by channel?",
  HINT_REQUEST,
  "Minimarkets, because their rate rose. I get Rp 30 billion.",
  "Sorry, 42 million times 5,000 times 10% is 21 miliar.",
  "Price cuts cost 10.8 billion more than they earn. The multi-buy offer loses too. Displays pay for themselves.",
  "Stop the price cuts and the multi-buy offer, which adds Rp 12 billion. The risk is losing shelf space, so pilot it in one region first.",
];

/** Every sentence of the script the candidate has not been told, plus the words only the rules use. */
function secretsLeft(view: SessionView): string[] {
  const script = SCRIPTS.find((s) => s.title === view.title)!;
  const said = view.turns.map((t) => t.content).join("\n");
  const shown = new Set(view.exhibits.map((e) => e.id));
  const lines = [
    ...script.facts.map((f) => f.answer),
    ...script.steps.flatMap((s) => [s.goal, s.prompt, s.movedOn, ...s.hints, ...s.checks.flatMap((c) => [c.advice, c.label, c.followUp ?? "", c.wrong ?? ""])]),
    ...script.criteria.flatMap((c) => [c.description, c.stretch]),
    ...script.modelAnswer.map((m) => m.body),
    ...script.exhibits.filter((e) => !shown.has(e.id)).flatMap((e) => [e.title, e.note ?? "", JSON.stringify(e.groups)]),
  ];
  return lines.filter((l) => l.length > 24 && !said.includes(l));
}
function expectNoSecrets(view: SessionView) {
  const sent = JSON.stringify(view);
  for (const line of secretsLeft(view)) expect(sent).not.toContain(JSON.stringify(line).slice(1, -1));
  for (const key of ["checks", "followUp", "tolerance", "modelAnswer", "criteria", "log", "disclosed"]) expect(sent).not.toContain(`"${key}`);
}

describeDb("interview sessions", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));
  afterEach(() => vi.mocked(ai.runAI).mockReset());

  const view = async (id: string) => (await getSessionView(owner.id, id))!;
  const say = async (id: string, content: string) => {
    const before = await view(id);
    return submitAnswer(owner.id, { sessionId: id, after: before.turns.at(-1)!.position, content });
  };
  const turnsOf = (id: string) => db().select().from(interviewTurns).where(eq(interviewTurns.sessionId, id));

  it("runs a whole case, shows data only when earned, and saves feedback", async () => {
    const id = await createSession(owner.id, { scriptId: renyahRaya.id });
    const first = await view(id);
    expect(first).toMatchObject({ active: true, step: 0, exhibits: [], kind: "case" });
    expectNoSecrets(first);

    const exhibits: string[][] = [];
    for (const answer of CASE_ANSWERS) {
      const result = await say(id, answer);
      expect(result.saved).toBe(true);
      expect(await view(id)).toEqual(result.view);
      expectNoSecrets(result.view);
      if (result.view.active) expect(await getSessionResults(owner.id, id)).toBeNull();
      exhibits.push(result.view.exhibits.map((e) => e.id));
    }
    expect(exhibits.map((e) => e.length)).toEqual([0, 0, 1, 1, 2, 2, 2, 3, 3, 3]);

    const done = await view(id);
    expect(done).toMatchObject({ active: false, hintsUsed: 1 });
    expect(done.turns.map((t) => t.position)).toEqual(done.turns.map((_, i) => i));

    const results = (await getSessionResults(owner.id, id))!;
    expect(results.feedback).toMatchObject({ engine: "rules", model: null });
    expect(results.feedback!.scores).toHaveLength(5);
    expect(results.notReached).toEqual([]);
    expect(results.modelAnswer.length).toBeGreaterThan(3);
    for (const s of results.feedback!.scores) expect(done.turns[s.turn!]).toMatchObject({ role: "candidate", content: expect.stringContaining(s.quote) });

    await expect(say(id, "One more thing")).resolves.toMatchObject({ saved: false });
    expect(await turnsOf(id)).toHaveLength(done.turns.length);
  }, 90_000);

  it("runs a whole behavioural interview", async () => {
    const id = await createSession(owner.id, { scriptId: behavioural.id });
    const story = "During my second year I led a team for a fair. We disagreed about the plan, so I met each member and listened. As a result we raised Rp 40 million and finished on time. I learned to ask first.";
    for (let i = 0; i < 12 && (await view(id)).active; i++) expectNoSecrets((await say(id, i === 0 ? "I led a project." : story)).view);
    const results = (await getSessionResults(owner.id, id))!;
    expect((await view(id)).active).toBe(false);
    expect(results.feedback!.scores.map((s) => s.criterion)).toEqual(["Situation", "Action", "Result with evidence", "Reflection", "Relevance"]);
    expect(results.modelAnswer).toEqual([]);
  }, 90_000);

  it("saves one answer when the same one is sent several times at once", async () => {
    const id = await createSession(owner.id, { scriptId: renyahRaya.id });
    const input = { sessionId: id, after: 0, content: "What is the goal?" };
    const results = await Promise.all([1, 2, 3, 4].map(() => submitAnswer(owner.id, input)));
    expect(results.every((r) => r.saved)).toBe(true);
    const again = await submitAnswer(owner.id, input);
    expect(again.saved).toBe(true);
    expect((await turnsOf(id)).filter((t) => t.role === "candidate")).toHaveLength(1);
    expect(again.view).toEqual(await view(id));
  });

  it("keeps one line of conversation when two tabs answer differently", async () => {
    const id = await createSession(owner.id, { scriptId: renyahRaya.id });
    const results = await Promise.all(["What is the goal?", "What do they sell?"].map((content) => submitAnswer(owner.id, { sessionId: id, after: 0, content })));
    expect(results.filter((r) => r.saved)).toHaveLength(1);
    const [row] = await db().select().from(interviewSessions).where(eq(interviewSessions.id, id));
    expect((row!.state as unknown as { log: unknown[] }).log).toHaveLength(1);
    expect((await turnsOf(id)).filter((t) => t.role === "candidate")).toHaveLength(1);
  });

  it("finishes early once, and says what was not reached", async () => {
    const id = await createSession(owner.id, { scriptId: renyahRaya.id });
    await say(id, "I am ready.");
    await say(id, "Revenue is price and volume, then costs, then the channel mix, and what competitors do.");
    await Promise.all([finishSession(owner.id, id), finishSession(owner.id, id)]);
    const results = (await getSessionResults(owner.id, id))!;
    expect(results.notReached).toEqual(["Analysis", "Numbers", "Recommendation"]);
    expect(await db().select().from(interviewFeedback).where(eq(interviewFeedback.sessionId, id))).toHaveLength(1);
  });

  it("finishes without a score when nothing was said", async () => {
    const id = await createSession(owner.id, { scriptId: behavioural.id });
    await finishSession(owner.id, id);
    expect((await getSessionResults(owner.id, id))!.feedback).toBeNull();
  });

  it("hides a session from everyone else", async () => {
    const id = await createSession(owner.id, { scriptId: renyahRaya.id });
    expect(await getSessionView(stranger.id, id)).toBeNull();
    expect(await getSessionResults(stranger.id, id)).toBeNull();
    await expect(submitAnswer(stranger.id, { sessionId: id, after: 0, content: "Hello" })).rejects.toThrow("no longer exists");
    await expect(finishSession(stranger.id, id)).rejects.toThrow("no longer exists");
    await expect(requestAIFeedback(stranger.id, id)).rejects.toThrow("no longer exists");
    expect(await listSessions(stranger.id)).toEqual([]);
    expect(await view(id)).toMatchObject({ active: true, step: 0 });
  });

  it("links only the person's own application", async () => {
    const [mine, theirs] = await Promise.all([owner, stranger].map((u) => createApplication(u.id, { company: "Northgate", roleTitle: "Analyst" })));
    await expect(createSession(owner.id, { scriptId: renyahRaya.id, applicationId: theirs })).rejects.toThrow("no longer exists");
    const id = await createSession(owner.id, { scriptId: renyahRaya.id, applicationId: mine });
    expect((await listSessions(owner.id)).find((s) => s.id === id)!.application).toEqual({ id: mine, label: "Analyst at Northgate" });
  });

  it("keeps rule-based feedback when AI does not answer, and replaces it when it does", async () => {
    const id = await createSession(owner.id, { scriptId: renyahRaya.id });
    await expect(requestAIFeedback(owner.id, id)).rejects.toThrow("Finish the interview first");
    await say(id, "I would look at revenue and costs first, then the channel mix, because profit has several drivers.");
    await finishSession(owner.id, id);

    vi.mocked(ai.runAI).mockResolvedValueOnce({ status: "failed", reason: "timeout", message: "Too slow." });
    expect(await requestAIFeedback(owner.id, id)).toEqual({ replaced: false, message: "Too slow." });
    expect((await getSessionResults(owner.id, id))!.feedback!.engine).toBe("rules");

    const scored = { criterion: "Structure", score: 4, comment: "Clear.", turn: 1, quote: "revenue and costs first", nextStep: "Go deeper." };
    vi.mocked(ai.runAI).mockResolvedValueOnce({ status: "ok", model: "test-model", data: { overall: 4, summary: "Good start.", scores: [scored, { ...scored, criterion: "Invented" }] } });
    expect(await requestAIFeedback(owner.id, id)).toEqual({ replaced: true, message: null });
    expect((await getSessionResults(owner.id, id))!.feedback).toMatchObject({ engine: "ai", model: "test-model", scores: [scored] });
  });
});
