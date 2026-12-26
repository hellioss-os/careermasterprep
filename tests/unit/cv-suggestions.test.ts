import { expect, it } from "vitest";
import type { FactInput } from "@/lib/ai/types";
import { contentFromFacts } from "@/lib/cv/content";
import { allBullets, reviewEdits } from "@/lib/cv/suggestions";

const fact: FactInput = { id: "00000000-0000-4000-8000-000000000001", kind: "experience", title: "Intern", organization: "PT Maju Jaya", startDate: "", endDate: "", detail: "Supported a review of 40 stores\nWrote a summary" };
const today = "2026-12-26";
const content = contentFromFacts({ fullName: "A", contactLine: "" }, [fact], today);
const [one, two] = allBullets(content);
const review = (...edits: { bulletId: string; text: string; factIds?: string[] }[]) =>
  reviewEdits(edits.map((e) => ({ reason: "Clearer", factIds: [fact.id], ...e })), { content, facts: [fact], job: null, today });

it("offers an edit that stays true, with what it changes", () => {
  expect(review({ bulletId: one!.id, text: " Supported a 40-store\nreview " })).toEqual({
    suggestions: [{ bulletId: one!.id, before: "Supported a review of 40 stores", after: "Supported a 40-store review", factIds: [fact.id], reason: "Clearer", warnings: [] }],
    withheld: 0,
  });
});
it("withholds invented numbers, skills and sources", () => {
  expect(review({ bulletId: one!.id, text: "Supported a review of 400 stores" }, { bulletId: two!.id, text: "Wrote a summary in Tableau" })).toEqual({ suggestions: [], withheld: 2 });
  expect(review({ bulletId: one!.id, text: "Supported a review", factIds: ["made-up"] })).toEqual({ suggestions: [], withheld: 1 });
});
it("passes warnings on, and ignores unknown, unchanged and repeated lines", () => {
  const { suggestions, withheld } = review({ bulletId: "nope", text: "x" }, { bulletId: two!.id, text: "Wrote a summary" }, { bulletId: one!.id, text: "Led a review of 40 stores" }, { bulletId: one!.id, text: "Reviewed 40 stores" });
  expect(withheld).toBe(0);
  expect(suggestions).toHaveLength(1);
  expect(suggestions[0]!.warnings[0]).toContain("stronger");
});
