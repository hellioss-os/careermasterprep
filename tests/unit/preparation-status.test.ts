import { describe, expect, it } from "vitest";
import { PREPARATION_STATUSES } from "@/lib/domain/preparation";
import { batchTitle, canMove, countStatuses, followStage, movesTo, progress } from "@/lib/preparation/status";
import { approvalBlocks, canApprove, type Reviewed } from "@/lib/preparation/review";
import { employerPage, SYSTEMS } from "@/lib/preparation/submission";

describe("moves", () => {
  it("lets only the person approve or say it was submitted", () => {
    for (const from of PREPARATION_STATUSES) {
      expect(canMove(from, "approved", "app")).toBe(false);
      expect(canMove(from, "submitted", "app")).toBe(false);
    }
    expect(movesTo("approved", "person")).toEqual(["needs_review"]);
  });
  it("never submits something that was not finished", () => {
    for (const from of ["queued", "preparing", "failed", "cancelled"] as const) expect(canMove(from, "submitted", "person")).toBe(false);
  });
  it("lets the app only work on what is waiting", () => {
    expect(movesTo("preparing", "app")).toEqual(["queued", "preparing"]);
    expect(canMove("needs_review", "preparing", "app")).toBe(false);
    expect(canMove("cancelled", "preparing", "app")).toBe(false);
  });
  it("does not remove what is being worked on or was submitted", () => {
    expect(movesTo("cancelled", "person")).toEqual(["queued", "needs_review", "awaiting_user_submission", "failed"]);
    expect(movesTo("cancelled", "app")).toEqual([]);
  });
  it("follows the tracker only with moves that exist", () => {
    for (const stage of ["submitted", "prepared", "preparing"] as const) {
      const f = followStage(stage)!;
      for (const from of f.from) expect(canMove(from, f.to, "person"), `${from} to ${f.to}`).toBe(true);
    }
    expect(followStage("interview")).toBeNull();
  });
});

describe("batch", () => {
  const counts = (over: Partial<ReturnType<typeof countStatuses>>) => ({ ...countStatuses([]), ...over });
  it("leaves cancelled rows out of the progress", () => {
    expect(progress(counts({ queued: 1, preparing: 1, needs_review: 2, failed: 1, cancelled: 3 }))).toEqual({ total: 5, done: 3, left: 2 });
  });
  it.each([
    [{ queued: 5 }, "Five jobs are waiting to be prepared"],
    [{ queued: 1, needs_review: 1 }, "One of 2 jobs is still to be prepared"],
    [{ needs_review: 1, failed: 1 }, "One application needs your review"],
    [{ awaiting_user_submission: 2 }, "Two applications are ready for you to send"],
    [{ failed: 1 }, "One job could not be prepared"],
    [{ submitted: 2 }, "You sent every application in this batch"],
    [{ cancelled: 2 }, "Nothing in this batch is in work"],
  ])("%o reads %s", (c, title) => expect(batchTitle(counts(c))).toBe(title));
});

describe("approval", () => {
  const ready: Reviewed = { status: "needs_review", stage: "preparing", hasCv: true, cvBlocks: 0, coverLetter: null, failedGates: 0, closedAt: null, anywayAt: null };
  it("is open when nothing blocks", () => expect(canApprove(ready)).toBe(true));
  it.each<[Partial<Reviewed>, string]>([
    [{ hasCv: false }, "no CV"],
    [{ cvBlocks: 2 }, "2 lines of the CV need"],
    [{ coverLetter: "Hello [Your reason: x]" }, "your own reason"],
    [{ failedGates: 1 }, "rules you out"],
    [{ stage: null }, "deleted"],
    [{ stage: "interview" }, "already at Interview"],
  ])("%o blocks", (over, words) => {
    expect(canApprove({ ...ready, ...over })).toBe(false);
    expect(approvalBlocks({ ...ready, ...over }).join(" ")).toContain(words);
  });
  it("goes on past a failed check once the person said so", () => expect(canApprove({ ...ready, failedGates: 1, anywayAt: new Date() })).toBe(true));
  it("asks again when the vacancy is taken down after that", () => {
    const [before, after] = [new Date("2027-01-01"), new Date("2027-01-03")];
    expect(approvalBlocks({ ...ready, closedAt: after, anywayAt: before }).join(" ")).toContain("took this vacancy down");
    expect(canApprove({ ...ready, closedAt: before, anywayAt: after, failedGates: 1 })).toBe(true);
  });
  it("only from review", () => expect(canApprove({ ...ready, status: "failed" })).toBe(false));
});

describe("sending", () => {
  it("has no system switched on", () => expect(SYSTEMS.every((s) => s.enabled === false)).toBe(true));
  it("links only to web addresses", () => {
    expect(employerPage("https://example.com/apply")).toBe("https://example.com/apply");
    for (const url of [null, "", "javascript:alert(1)", "nonsense"]) expect(employerPage(url)).toBeNull();
  });
});
