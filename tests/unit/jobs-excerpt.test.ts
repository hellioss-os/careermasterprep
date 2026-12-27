import { expect, it } from "vitest";
import { onlyExcerpt } from "@/app/(app)/jobs/excerpt";

const snippet = { textKind: "snippet" as const, description: "Analyst at Example. Apply now." };

it("asks for the text only when a search excerpt is what the job holds", () => {
  expect(onlyExcerpt({ source: "url", description: snippet.description }, snippet)).toBe(true);
  // The index changed its excerpt after the job was saved.
  expect(onlyExcerpt({ source: "url", description: "Older words." }, snippet)).toBe(true);
  expect(onlyExcerpt({ source: "manual", description: "" }, snippet)).toBe(true);
  expect(onlyExcerpt({ source: "text", description: "Pasted by the person." }, snippet)).toBe(false);
  expect(onlyExcerpt({ source: "manual", description: "Typed by the person." }, snippet)).toBe(false);
  expect(onlyExcerpt({ source: "url", description: "x".repeat(5000) }, snippet)).toBe(false);
  expect(onlyExcerpt({ source: "url", description: "Short." }, { textKind: "full", description: "Short." })).toBe(false);
  expect(onlyExcerpt({ source: "url", description: "" }, null)).toBe(false);
});
