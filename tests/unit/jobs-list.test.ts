import { describe, expect, it } from "vitest";
import { filterHref, isOutOfDate, listTitle, readFilters, rowFit, sortRows, type JobRow } from "@/lib/jobs/list";
import { newJobSchema } from "@/lib/jobs/schema";

const TODAY = "2026-12-26";
const row = (title: string, over: Partial<JobRow> = {}): JobRow => ({
  id: title, title, company: "Acme", location: null, source: "text", status: "saved", deadline: null, postedOn: null, createdAt: new Date(0), isSample: false, host: null, fit: null, ...over,
});
const fit = (score: number | null, failed: NonNullable<JobRow["fit"]>["failed"] = []) => ({ fit: { band: "", score, failed, outOfDate: false } });
const titles = (rows: JobRow[]) => rows.map((r) => r.title);

describe("filters", () => {
  it("ignores values it does not know", () => {
    expect(readFilters({ status: "x", sort: "toString", q: ["a", "b"] })).toEqual({ status: "saved", sort: "deadline", q: "a" });
  });
  it("keeps the others when one changes, and leaves defaults out", () => {
    const filters = readFilters({ q: "a&b", sort: "fit" });
    expect(filterHref(filters, { status: "applied" })).toBe("/jobs?status=applied&q=a%26b&sort=fit");
    expect(filterHref(readFilters({}))).toBe("/jobs");
  });
});

describe("order", () => {
  it("puts open deadlines first and closed ones last", () => {
    expect(titles(sortRows([row("closed", { deadline: "2026-12-01" }), row("none"), row("late", { deadline: "2027-02-01" }), row("today", { deadline: TODAY })], "deadline", TODAY))).toEqual(["today", "late", "none", "closed"]);
  });
  it("puts a failed gate below an unknown score", () => {
    expect(titles(sortRows([row("failed", fit(90, ["degree"])), row("unknown", fit(null)), row("ok", fit(40))], "fit", TODAY))).toEqual(["ok", "unknown", "failed"]);
  });
});

describe("title", () => {
  it.each([
    [[], "Add a job to see what it asks for and how you fit"],
    [[row("A", { status: "applied" })], "No saved jobs are waiting for your decision"],
    [[row("A")], "1 saved job is waiting for your decision"],
    [[row("A"), row("B", { deadline: "2026-12-01" })], "2 saved jobs are waiting for your decision"],
    [[row("A", { deadline: "2026-12-27" }), row("B")], "A at Acme closes tomorrow"],
    [[row("A", { deadline: "2026-12-27" }), row("B", { deadline: TODAY }), row("C")], "2 of your 3 saved jobs close within 7 days"],
  ])("case %#", (rows, title) => expect(listTitle(rows, TODAY)).toBe(title));
});

it("applies today's deadline to an old check", () => {
  const saved = { score: 80, coverage: 100, dimensions: [], gates: [], createdAt: new Date(0) };
  expect(rowFit(saved, "2026-12-25", TODAY, false)?.failed).toEqual(["deadline"]);
  expect(rowFit(saved, TODAY, TODAY, false)).toMatchObject({ band: "Strong", failed: [] });
});

it("is out of date after a change or when a fact is gone", () => {
  const checked = { createdAt: new Date(1000), dimensions: [{ key: "analytical" as const, score: 1, gaps: [], evidence: [{ factId: "f", factText: "", jobQuote: "" }] }] };
  expect(isOutOfDate(checked, new Date(999), new Set(["f"]))).toBe(false);
  expect(isOutOfDate(checked, new Date(1001), new Set(["f"]))).toBe(true);
  expect(isOutOfDate(checked, null, new Set())).toBe(true);
});

it("checks what a person enters", () => {
  const base = { source: "manual" as const, title: "", company: "", location: "", employmentType: "", salary: "", postedOn: "", deadline: "", url: "", description: "" };
  expect(newJobSchema.safeParse(base).success).toBe(false);
  expect(newJobSchema.safeParse({ ...base, title: "A", url: "javascript:alert(1)" }).success).toBe(false);
  expect(newJobSchema.safeParse({ ...base, title: "A", deadline: "2027-02-30" }).success).toBe(false);
  expect(newJobSchema.parse({ ...base, title: "  A\u0000 " })).toMatchObject({ title: "A", company: null, deadline: null, url: null });
});
