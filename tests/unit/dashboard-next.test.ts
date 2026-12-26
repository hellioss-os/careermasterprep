import { describe, expect, it } from "vitest";
import { dashboardTitle, due, nextDate, whatIsNext, type TrackedApplication } from "@/lib/tracker/next";

const today = "2027-01-10";
let n = 0;
const app = (over: Partial<TrackedApplication> = {}): TrackedApplication => ({
  id: `a${n++}`,
  company: "Northgate",
  roleTitle: "Analyst",
  stage: "preparing",
  deadline: null,
  nextAction: "",
  nextActionDue: null,
  isSample: false,
  ...over,
});
const title = (apps: TrackedApplication[], suggestions: Parameters<typeof whatIsNext>[1] = []) =>
  dashboardTitle(apps, whatIsNext(apps, suggestions, today), today);

describe("due", () => {
  it.each([
    ["2027-01-08", "Overdue by 2 days", "danger"],
    ["2027-01-09", "Overdue by 1 day", "danger"],
    ["2027-01-10", "Due today", "danger"],
    ["2027-01-11", "Due tomorrow", "warning"],
    ["2027-01-17", "Due in 7 days", "warning"],
    ["2027-01-18", "Due 18 Jan 2027", null],
  ])("%s is %s", (day, label, tone) => expect(due(day, today)).toEqual({ label, tone }));
});

describe("nextDate", () => {
  it("takes the earlier of the deadline and the next action", () => {
    expect(nextDate(app({ deadline: "2027-02-01", nextAction: "Draft", nextActionDue: "2027-01-12" }))).toBe("2027-01-12");
  });
  it("ignores the application deadline once submitted, and everything once closed", () => {
    expect(nextDate(app({ stage: "submitted", deadline: "2027-01-01" }))).toBeNull();
    expect(nextDate(app({ stage: "rejected", deadline: "2027-01-01", nextAction: "x", nextActionDue: "2027-01-01" }))).toBeNull();
  });
});

describe("whatIsNext", () => {
  it("merges deadlines, actions and suggestions, soonest first and undated last", () => {
    const a = app({ id: "a", company: "Aksara", deadline: "2027-01-12", nextAction: "Ask for a referral" });
    const b = app({ id: "b", company: "Bintang", stage: "interview", deadline: "2026-12-01", nextAction: "Practise a case", nextActionDue: "2027-01-09" });
    const items = whatIsNext([a, b], [{ messageId: "m", applicationId: "b", stage: "offer" }], today);
    expect(items.map((i) => [i.kind, i.date])).toEqual([
      ["action", "2027-01-09"],
      ["suggestion", null],
      ["deadline", "2027-01-12"],
      ["action", null],
    ]);
    expect(items[1]).toMatchObject({ title: "Check whether Bintang moved you to Offer", href: "/applications/b#message-m" });
    expect(items[2]).toMatchObject({ title: "Submit your application to Aksara", href: "/applications/a" });
  });
  it("leaves out suggestions that no longer apply", () => {
    const items = whatIsNext([app({ id: "a", stage: "offer" }), app({ id: "b", stage: "withdrawn" })], [
      { messageId: "1", applicationId: "a", stage: "interview" },
      { messageId: "2", applicationId: "b", stage: "offer" },
      { messageId: "3", applicationId: "gone", stage: "offer" },
    ], today);
    expect(items).toEqual([]);
  });
});

describe("dashboardTitle", () => {
  it("covers no applications, and none active", () => {
    expect(title([])).toBe("Start with one role you want to apply for");
    expect(title([app({ stage: "rejected" })])).toBe("No application is active, so add the next role");
  });
  it("puts passed dates first", () => {
    expect(title([app({ deadline: "2027-01-08" }), app({ company: "B", deadline: "2027-01-12" })])).toBe("The Northgate deadline has passed");
    expect(title([app({ stage: "interview", nextAction: "x", nextActionDue: "2027-01-08" })])).toBe("One task for Northgate is overdue");
    expect(title([app({ deadline: "2027-01-08" }), app({ company: "B", deadline: "2027-01-07" })])).toBe("Two dates have passed, B first");
  });
  it("then deadlines within a week, soonest first", () => {
    expect(title([app({ company: "B", deadline: "2027-01-13" }), app({ deadline: "2027-01-12" })])).toBe("Two deadlines fall within a week, Northgate first");
    expect(title([app({ deadline: "2027-01-12" })])).toBe("The Northgate deadline is in 2 days");
    expect(title([app({ deadline: today })])).toBe("The Northgate deadline is today");
    expect(title([app({ company: "B", deadline: "2027-01-16" }), app({ nextAction: "x", nextActionDue: "2027-01-11" })])).toBe("Two dates fall within a week, Northgate first");
  });
  it("then tasks, then suggestions", () => {
    expect(title([app({ nextAction: "x", nextActionDue: "2027-01-11" })])).toBe("One task for Northgate is due tomorrow");
    expect(title([app({ nextAction: "x", nextActionDue: "2027-01-11" }), app({ company: "B", nextAction: "y", nextActionDue: "2027-01-12" })])).toBe(
      "Two tasks are due within a week, Northgate first",
    );
    expect(title([app({ id: "s", stage: "submitted" })], [{ messageId: "m", applicationId: "s", stage: "interview" }])).toBe(
      "A message suggests Northgate moved you to Interview",
    );
  });
  it("then says it is calm, or that next steps are missing", () => {
    expect(title([app({ deadline: "2027-03-01" }), app()])).toBe("Nothing is due within a week across 2 active applications");
    expect(title([app({ deadline: "2027-03-01" })])).toBe("Nothing is due within a week for Northgate");
    expect(title([app()])).toBe("Give your Northgate application a next step");
    expect(title([app(), app(), app({ stage: "withdrawn" })])).toBe("Give your 2 active applications a next step");
  });
  it("shortens a very long company name", () => {
    expect(title([app({ company: "x".repeat(150) })]).length).toBeLessThan(90);
  });
});

describe("prepared applications and batches", () => {
  const next = (apps: TrackedApplication[], batches: Parameters<typeof whatIsNext>[3]) => whatIsNext(apps, [], today, batches);
  it("asks to send what is prepared, from the place where its files are", () => {
    const items = next([app({ id: "p", stage: "prepared", deadline: "2027-01-12" })], { batches: [], sendFrom: { p: "/prepare/b#p-1" } });
    expect(items).toMatchObject([{ kind: "send", date: "2027-01-12", title: "Send your application to Northgate", href: "/prepare/b#p-1" }]);
    expect(next([app({ id: "q", stage: "prepared" })], undefined)).toMatchObject([{ kind: "send", href: "/applications/q" }]);
  });
  it("counts the deadline of a prepared application as open", () => {
    expect(nextDate(app({ stage: "prepared", deadline: "2027-01-12" }))).toBe("2027-01-12");
    expect(title([app({ stage: "prepared", deadline: "2027-01-08" })])).toBe("The Northgate deadline has passed");
    expect(title([app({ stage: "prepared" })])).toBe("Your Northgate application is prepared but not sent");
  });
  it("lists batches that wait, before what has no date", () => {
    const batches = [{ batchId: "b", review: 2, waiting: 1, onlyCompany: null }];
    const items = next([app({ nextAction: "x" })], { batches, sendFrom: {} });
    expect(items.map((i) => [i.kind, i.title, i.href])).toEqual([
      ["review", "Review two applications before you approve them", "/prepare/b"],
      ["resume", "Continue preparing one application", "/prepare/b"],
      ["action", "x", expect.any(String)],
    ]);
    expect(dashboardTitle([], items, today)).toBe("Two applications need your review before you send them");
  });
});
