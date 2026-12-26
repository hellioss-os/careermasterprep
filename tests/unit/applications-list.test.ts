import { describe, expect, it } from "vitest";
import type { ListedApplication } from "@/lib/tracker/list";
import { applicationTitle, countStages, listHref, listTitle, parseListState, selectApplications, sourceLine } from "@/lib/tracker/list";

const today = "2027-01-10";
const app = (id: string, over: Partial<ListedApplication> = {}): ListedApplication => ({
  id,
  company: "Northgate",
  roleTitle: "Analyst",
  location: "",
  stage: "preparing",
  deadline: null,
  nextAction: "",
  nextActionDue: null,
  isSample: false,
  updatedAt: new Date("2027-01-01"),
  ...over,
});

describe("list state in the URL", () => {
  it("falls back to active and next date for anything unknown", () => {
    expect(parseListState({})).toEqual({ stage: "active", q: "", sort: "due" });
    expect(parseListState({ stage: "nope", sort: ["a", "b"], q: ["  x ", "y"] })).toEqual({ stage: "active", q: "x", sort: "due" });
    expect(parseListState({ stage: "interview", sort: "recent" })).toEqual({ stage: "interview", q: "", sort: "recent" });
  });
  it("builds short links that parse back", () => {
    expect(listHref({ stage: "active", q: "", sort: "due" })).toBe("/applications");
    const state = { stage: "closed", q: "a&b c", sort: "recent" } as const;
    expect(parseListState(Object.fromEntries(new URL(listHref(state), "http://x").searchParams))).toEqual(state);
  });
});

describe("selectApplications", () => {
  const apps = [
    app("late", { deadline: "2027-02-01" }),
    app("none", { company: "Bintang", updatedAt: new Date("2027-01-09") }),
    app("soon", { roleTitle: "Consultant", stage: "interview", nextAction: "x", nextActionDue: "2027-01-12" }),
    app("closed", { stage: "rejected", deadline: "2026-01-01" }),
  ];
  const ids = (state: Parameters<typeof selectApplications>[1]) => selectApplications(apps, state).map((a) => a.id);
  it("filters by stage group and by one stage", () => {
    expect(ids({ stage: "active", q: "", sort: "due" })).toEqual(["soon", "late", "none"]);
    expect(ids({ stage: "closed", q: "", sort: "due" })).toEqual(["closed"]);
    expect(ids({ stage: "interview", q: "", sort: "due" })).toEqual(["soon"]);
    expect(ids({ stage: "all", q: "", sort: "due" })).toHaveLength(4);
  });
  it("searches company and role without regard to case, matching every word", () => {
    expect(ids({ stage: "all", q: "BINT", sort: "due" })).toEqual(["none"]);
    expect(ids({ stage: "all", q: "consultant north", sort: "due" })).toEqual(["soon"]);
    expect(ids({ stage: "all", q: "%", sort: "due" })).toEqual([]);
  });
  it("sorts by latest change", () => expect(ids({ stage: "active", q: "", sort: "recent" })[0]).toBe("none"));
  it("counts every stage", () => {
    expect(countStages(apps)).toMatchObject({ preparing: 2, interview: 1, rejected: 1, offer: 0, active: 3, closed: 1, all: 4 });
  });
});

describe("titles", () => {
  it("says what the list means", () => {
    expect(listTitle([], today)).toBe("Track your first application here");
    expect(listTitle([app("a")], today)).toBe("One application is active");
    expect(listTitle([app("a"), app("b", { stage: "interview" }), app("c", { stage: "interview" })], today)).toBe("Three applications are active, two at interview");
    expect(listTitle([app("a", { stage: "offer" })], today)).toBe("One application is active, one with an offer");
    expect(listTitle([app("a", { deadline: "2027-01-01" }), app("b")], today)).toBe("One of your 2 active applications is overdue");
    expect(listTitle([app("a", { stage: "rejected" })], today)).toBe("No application is active, one is closed");
  });
  it("says where one application stands", () => {
    const t = (over: Partial<ListedApplication>, submittedOn: string | null = null) => applicationTitle({ ...app("a", over), submittedOn }, today);
    expect(t({ deadline: "2027-01-13" })).toBe("3 days left to apply to Northgate");
    expect(t({ deadline: "2027-01-11" })).toBe("1 day left to apply to Northgate");
    expect(t({ deadline: today })).toBe("Today is the last day to apply to Northgate");
    expect(t({ deadline: "2027-01-01" })).toBe("The Northgate deadline has passed");
    expect(t({})).toBe("You are preparing your Northgate application");
    expect(t({ stage: "submitted" }, "2027-01-07")).toBe("You applied to Northgate 3 days ago");
    expect(t({ stage: "prepared" })).toBe("Your Northgate application is prepared but not sent yet");
    expect(t({ stage: "screening" })).toBe("Northgate is reviewing your application");
    expect(t({ stage: "submitted" })).toBe("You are waiting to hear from Northgate");
    expect(t({ stage: "rejected" })).toBe("Northgate did not take this application further");
  });
  it("says how much of the list is sample data", () => {
    expect(sourceLine([app("a")])).toBe("1 application you logged");
    expect(sourceLine([app("a"), app("b", { isSample: true })])).toBe("2 applications, 1 of them sample data");
    expect(sourceLine([app("b", { isSample: true })])).toBe("1 application, sample data");
  });
});
