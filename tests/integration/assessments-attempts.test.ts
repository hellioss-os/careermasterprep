import { afterAll, beforeAll, expect, it } from "vitest";
import { numerical } from "@/content/assessments/numerical";
import { finishAttempt, getAttemptView, listAttempts, saveAttemptAnswer, startAttempt } from "@/server/assessments/attempts";
import { createTestUser, describeDb } from "./helpers";

describeDb("assessment attempts", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(() => Promise.all([owner.cleanup(), stranger.cleanup()]));

  it("saves, resumes, scores on the server and then locks", async () => {
    const attemptId = await startAttempt(owner.id, numerical.id);
    const save = (questionId: string, optionId: string) => saveAttemptAnswer(owner.id, { attemptId, questionId, optionId });
    // At the same time, as from two tabs: neither answer may be lost.
    await Promise.all(numerical.questions.slice(0, 6).map((q) => save(q.id, q.answer)));
    await save(numerical.questions[0]!.id, "d");

    const open = (await getAttemptView(owner.id, attemptId))!;
    expect(open).toMatchObject({ status: "active", answers: { "tea-growth": "d", "tea-share": "c" } });
    const sent = JSON.stringify(open);
    expect(sent).not.toContain("explanation");
    expect(sent).not.toContain('"answer"');
    expect(sent).not.toContain("correct");

    await Promise.all([finishAttempt(owner.id, attemptId), finishAttempt(owner.id, attemptId)]);
    const done = (await getAttemptView(owner.id, attemptId))!;
    expect(done).toMatchObject({ status: "completed", correct: 5, total: 8 });
    expect(done.questions[0]).toMatchObject({ chosen: "d", answer: "b" });

    await expect(save("tea-growth", "b")).rejects.toThrow("can no longer be changed");
    expect(await getAttemptView(owner.id, attemptId)).toEqual(done);
    expect(await listAttempts(owner.id)).toMatchObject([{ id: attemptId, active: false, answered: 6, correct: 5, total: 8 }]);
  });

  it("refuses an answer or a set that does not exist", async () => {
    const attemptId = await startAttempt(owner.id, numerical.id);
    await expect(saveAttemptAnswer(owner.id, { attemptId, questionId: "tea-growth", optionId: "z" })).rejects.toThrow("not one of the options");
    await expect(saveAttemptAnswer(owner.id, { attemptId, questionId: "nope", optionId: "a" })).rejects.toThrow("not one of the options");
    await expect(startAttempt(owner.id, "nope")).rejects.toThrow("no longer exists");
  });

  it("hides an attempt from everyone else", async () => {
    const attemptId = await startAttempt(owner.id, numerical.id);
    expect(await getAttemptView(stranger.id, attemptId)).toBeNull();
    await expect(saveAttemptAnswer(stranger.id, { attemptId, questionId: "tea-growth", optionId: "b" })).rejects.toThrow("no longer exists");
    await expect(finishAttempt(stranger.id, attemptId)).rejects.toThrow("no longer exists");
    expect(await listAttempts(stranger.id)).toEqual([]);
    expect(await getAttemptView(owner.id, attemptId)).toMatchObject({ status: "active", answers: {} });
  });
});
