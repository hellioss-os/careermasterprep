import { describe, expect, it } from "vitest";
import type { FactInput } from "@/lib/ai/types";
import { checkedLetter, hasGap, outlineLetter } from "@/lib/preparation/letter";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const fact = (n: number, over: Partial<FactInput>): FactInput => ({ id: id(n), kind: "experience", title: "", organization: "", startDate: "", endDate: "", detail: "", ...over });
const facts = [
  fact(1, { title: "Market research intern", organization: "Lintas Advisory", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Interviewed 14 shop owners. Built the price model in Excel." }),
  fact(2, { kind: "education", title: "Bachelor of Economics", organization: "Universitas Contoh", startDate: "Aug 2023", endDate: "Aug 2027" }),
  fact(3, { kind: "skill", title: "Excel" }),
  fact(4, { kind: "award", title: "Case competition finalist", endDate: "2025" }),
];
const basis = { job: { title: "Junior Analyst", company: "Northgate Consulting" }, facts, fullName: "Test Person", today: "2026-12-26" };

describe("outline without AI", () => {
  const letter = outlineLetter({ ...basis, matched: [id(4)] });
  it("names the job and marks the gap for the person's own reason", () => {
    expect(letter).toContain("I am applying for the Junior Analyst role at Northgate Consulting.");
    expect(hasGap(letter)).toBe(true);
    expect(letter).toContain("Yours faithfully,\nTest Person");
  });
  it("holds only what the facts say, matched ones first, and marks unfinished study", () => {
    expect(letter.split("\n").filter((l) => l.startsWith("- "))).toEqual([
      "- Case competition finalist (2025)",
      "- Market research intern, Lintas Advisory (Jun 2025 – Aug 2025): Interviewed 14 shop owners. Built the price model in Excel.",
      "- Bachelor of Economics, Universitas Contoh (Aug 2023 – Expected Aug 2027)",
      "- Skills: Excel",
    ]);
  });
  it("works without any fact or name", () => {
    const bare = outlineLetter({ ...basis, facts: [], fullName: "", matched: [] });
    expect(bare).not.toContain("What I bring");
    expect(bare.endsWith("Yours faithfully,")).toBe(true);
  });
  it("sees the gap until it is gone", () => {
    expect(hasGap("[your  Reason: because]")).toBe(true);
    expect(hasGap("I like the work you do.")).toBe(false);
  });
});

describe("letter from AI", () => {
  const check = (paragraphs: { text: string; factIds: string[] }[]) => checkedLetter({ ...basis, letter: { paragraphs }, truthJob: { title: "Junior Analyst", company: "Northgate Consulting", description: "" } });
  const good = { text: "At Lintas Advisory I interviewed 14 shop owners, which suits the Junior Analyst role at Northgate Consulting.", factIds: [id(1)] };
  it("keeps what the facts support and drops the rest", () => {
    const letter = check([good, { text: "I interviewed 40 shop owners.", factIds: [id(1)] }, { text: "I have always dreamed of joining you.", factIds: [] }, { text: "I built models in Tableau.", factIds: [id(1)] }])!;
    expect(letter).toContain("interviewed 14 shop owners");
    expect(letter).not.toMatch(/40|dreamed|Tableau/);
  });
  it("still leaves the reason to the person", () => expect(hasGap(check([good])!)).toBe(true));
  it("is nothing when no paragraph holds", () => expect(check([{ text: "I doubled revenue.", factIds: [id(1)] }])).toBeNull());
  it.each([
    "At Northgate Consulting I worked as a Junior Analyst.",
    "I worked as a Junior Analyst for two years.",
    "I spent a year with Northgate and interviewed 14 shop owners.",
    "In the Junior Analyst role at Northgate Consulting I interviewed 14 shop owners.",
    "I am applying for the Junior Analyst role at Northgate Consulting, where I worked last summer.",
    "I am applying for the Junior Analyst role at Northgate Consulting. I interned there in 2025.",
    "I interviewed 14 shop owners. I have already worked with your team.",
    "I have the right to work in Singapore and need no sponsorship.",
    "I led the research team and managed the client relationship.",
    "I am a chartered accountant.",
  ])("drops “%s”", (text) => expect(check([{ text, factIds: [id(1)] }])).toBeNull());
  it.each([
    "I am applying for the Junior Analyst role at Northgate Consulting.",
    "I interviewed 14 shop owners, and I would bring this to the role at Northgate Consulting.",
    "Interviewing 14 shop owners prepared me for the Junior Analyst position.",
  ])("keeps “%s”", (text) => expect(check([{ text, factIds: [id(1)] }])).toContain(text));
  it("lets the person name an employer they did work for", () => {
    const own = { ...basis, job: { title: "Market research intern", company: "Lintas Advisory" } };
    const text = "At Lintas Advisory I interviewed 14 shop owners.";
    expect(checkedLetter({ ...own, letter: { paragraphs: [{ text, factIds: [id(1)] }] }, truthJob: { ...own.job, description: "" } })).toContain(text);
  });
});
