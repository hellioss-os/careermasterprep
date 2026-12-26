import { expect, it } from "vitest";
import type { FactInput } from "@/lib/ai/types";
import { compareWithFacts } from "@/lib/preparation/compare";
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
