import { expect, it } from "vitest";
import type { FactInput } from "@/lib/ai/types";
import { compareWithFacts, groupLines, missingLines, topOfCv } from "@/lib/preparation/compare";
import { contentFromFacts } from "@/lib/cv/content";

const fact = (id: string, over: Partial<FactInput>): FactInput => ({ id, kind: "experience", title: "Intern", organization: "Lintas", startDate: "", endDate: "", detail: "", ...over });
const facts = [fact("a", { detail: "Interviewed 14 shop owners." }), fact("b", { kind: "skill", title: "Excel" }), fact("c", { kind: "skill", title: "SQL" })];
const content = contentFromFacts({ fullName: "", contactLine: "" }, facts, "2026-12-26");

it("finds the person's own words unchanged, bold or not", () => {
  const bold = structuredClone(content);
  bold.sections[0]!.entries[0]!.bullets[0]!.text = "Interviewed **14 shop owners**.";
  for (const c of [content, bold]) expect(compareWithFacts(c, facts).lines.map((l) => [l.text, l.changed])).toEqual([["Interviewed 14 shop owners.", false], ["Excel, SQL", false]]);
});
it("marks a reworded line and lists what was left out", () => {
  const other = structuredClone(content);
  other.sections[0]!.entries[0]!.bullets[0]!.text = "Spoke with 14 shop owners.";
  other.sections.pop();
  const { lines, unused } = compareWithFacts(other, facts);
  expect(lines).toMatchObject([{ changed: true, facts: [{ id: "a" }] }]);
  expect(unused.map((f) => f.id)).toEqual(["b", "c"]);
});

it("lists the lines of a used fact that are not on the CV, and not the reworded or unused ones", () => {
  const long = [fact("a", { detail: "Interviewed 14 shop owners in Jakarta.\nBuilt the price model in Excel.\nWrote the weekly report." }), fact("z", { title: "Other", detail: "Never used." })];
  const cv = contentFromFacts({ fullName: "", contactLine: "" }, [long[0]!], "2026-12-26");
  const bullets = cv.sections[0]!.entries[0]!.bullets;
  bullets.pop();
  bullets[0]!.text = "Interviewed **14 shop owners** across Jakarta.";
  expect(missingLines(cv, long, "2026-12-26").map((m) => [m.fact.id, m.text])).toEqual([["a", "Wrote the weekly report."]]);
});
it("shows the contact line as it is printed, and the summary with its facts", () => {
  const cv = { ...contentFromFacts({ fullName: "Test Person", contactLine: "test@example.com | [Portfolio](https://example.com/me)" }, facts, "2026-12-26"), summary: { text: "I **interviewed** shop owners.", factIds: ["a"] } };
  const top = topOfCv(cv, facts, "one_page");
  expect(top.contact.map((r) => [r.text.trim(), r.link])).toEqual([["test@example.com", undefined], ["|", undefined], ["Portfolio", "https://example.com/me"]]);
  expect(top.summary).toMatchObject({ text: "I interviewed shop owners.", facts: [{ id: "a" }] });
  expect(topOfCv({ ...cv, contactLine: "", summary: { text: "", factIds: [] } }, facts, "one_page")).toEqual({ contact: [], summary: null });
});

it("lists lines of a long fact that no CV entry could hold", () => {
  const numbers = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen"];
  const long = [fact("a", { detail: numbers.map((n) => `Visited shop ${n} and ${n} wrote ${n} notes.`).join("\n") })];
  const cv = contentFromFacts({ fullName: "", contactLine: "" }, long, "2026-12-26");
  expect(missingLines(cv, long, "2026-12-26").map((m) => m.text)).toEqual(["Visited shop thirteen and thirteen wrote thirteen notes.", "Visited shop fourteen and fourteen wrote fourteen notes."]);
});
it("puts neighbouring lines from the same facts together, so a fact is shown once", () => {
  const two = [fact("a", { detail: "First.\nSecond." }), facts[1]!];
  const { lines } = compareWithFacts(contentFromFacts({ fullName: "", contactLine: "" }, two, "2026-12-26"), two);
  expect(groupLines(lines).map((g) => [g.facts.map((f) => f.id), g.lines.map((l) => l.text)])).toEqual([[["a"], ["First.", "Second."]], [["b"], ["Excel"]]]);
});
it("does not call a label in front of a list of skills a rewording", () => {
  const cv = structuredClone(content);
  cv.sections.at(-1)!.entries[0]!.bullets[0]!.text = "**Skills:** Excel, SQL";
  expect(compareWithFacts(cv, facts).lines.at(-1)).toMatchObject({ text: "Skills: Excel, SQL", changed: false });
});
