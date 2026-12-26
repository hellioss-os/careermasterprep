import { describe, expect, it } from "vitest";
import type { CvContent } from "@/lib/domain/cv";
import { factsFromText } from "@/lib/cv/facts-from-text";
import { checkTruth } from "@/lib/cv/truth";
import { classifyMessage } from "@/lib/messages/classify";
import { readFilters } from "@/lib/jobs/list";
import { extract } from "@/server/documents/extract";
import { Document, Packer, Paragraph } from "docx";

// Found by an independent review. Each input once blocked the server for seconds, or let something untrue through.
async function within(ms: number, run: () => unknown) {
  const started = performance.now();
  await run();
  expect(performance.now() - started).toBeLessThan(ms);
}

const FACT = "11111111-1111-4111-8111-111111111111";
const degree = (endDate: string) => ({ id: FACT, kind: "education" as const, title: "Bachelor of Economics", organization: "Universitas Contoh", startDate: "Aug 2023", endDate, detail: "" });
const cv = (text: string, dates = ""): CvContent => ({
  fullName: "T",
  contactLine: "",
  summary: { text: "", factIds: [] },
  sections: [{ id: "s", title: "Education", entries: [{ id: "e", heading: "Bachelor of Economics", organization: "Universitas Contoh", dates, factIds: [FACT], bullets: [{ id: "b", text, factIds: [FACT] }] }] }],
});

describe("hostile or broken text is handled quickly", () => {
  it("message with many phrases and spaces", () => within(1500, () => classifyMessage({ subject: "", body: `${"if hackerrank ".repeat(700)}${" ".repeat(9000)}` } as never, "submitted")));
  it("Word file with very many spaces", async () => {
    const file = await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph(`a${" ".repeat(60_000)}b`)] }] }));
    await within(2500, async () => expect((await extract("docx", new Uint8Array(file))).text).toContain("a"));
  });
  it("CV text that is one endless line", () =>
    within(1500, () => {
      factsFromText(`Skills\n${",".repeat(100_000)}`);
      factsFromText(`Experience\n${"(".repeat(100_000)}`);
    }));
  it("repeated words in a CV line and a job post", () =>
    within(1000, () => checkTruth({ content: cv("data ".repeat(100)), facts: [degree("Aug 2027")], job: { title: null, company: null, description: "data ".repeat(2000) }, today: "2026-12-26" })));
});

describe("copied words", () => {
  const job = { title: "Analyst", company: "Acme", description: "You will turn messy client questions into clear plans for the team." };
  const copied = (text: string) => checkTruth({ content: cv(text), facts: [degree("Aug 2027")], job, today: "2026-12-26" }).filter((i) => i.code === "copied_from_job");
  it("are still found", () => {
    expect(copied("Learned to turn messy client questions into clear plans")[0]?.message).toContain("turn messy client questions into clear plans");
    expect(copied("Studied client questions and clear plans")).toEqual([]);
  });
});

describe("a degree that ends about now", () => {
  const issues = (endDate: string, today: string) => checkTruth({ content: cv("Graduated with a degree in economics"), facts: [degree(endDate)], today }).filter((i) => i.code === "unfinished_not_marked");
  it("asks, without blocking someone who has finished", () => {
    for (const [end, today] of [
      ["2027", "2027-01-05"],
      ["Aug 2027", "2027-08-01"],
    ] as const) {
      expect(issues(end, today).length, end).toBeGreaterThan(0);
      expect(issues(end, today).every((i) => i.level === "warn"), end).toBe(true);
    }
  });
  it("blocks a clear claim to have finished early, and leaves old degrees alone", () => {
    expect(issues("Aug 2027", "2026-12-26").some((i) => i.level === "block")).toBe(true);
    expect(issues("Aug 2025", "2026-12-26")).toEqual([]);
  });
});

it("does not take a moved interview for a rejection with confidence", () => {
  const found = classifyMessage({ subject: "", body: "We regret to inform you that your interview has to be moved to Friday." } as never, "interview");
  expect(found?.confidence).not.toBe("high");
});

it("drops the NUL character from a search", () => expect(readFilters({ q: "ab\0c" }).q).toBe("abc"));
