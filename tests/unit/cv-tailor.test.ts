import { describe, expect, it } from "vitest";
import { diffContent } from "@/lib/cv/diff";
import { fitCv } from "@/lib/cv/page";
import { proposeCuts, scorerFor, without } from "@/lib/cv/relevance";
import { emphasise, tailor, type TailorFact } from "@/lib/cv/tailor";
import { plainText } from "@/lib/cv/text";
import { blocks, checkTruth, type TruthJob } from "@/lib/cv/truth";
import { cvContentSchema, type CvContent } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";

const TODAY = "2026-12-26";
let n = 0;
const fact = (f: Partial<TailorFact>): TailorFact => ({ id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, kind: "experience", title: "", organization: "", startDate: "", endDate: "", detail: "", ...f });
const filler = (what: string) => `Kept the ${what} folder in order and answered questions from other teams about where to find each file in it`;
const facts = [
  fact({ title: "Data Analyst Intern", organization: "Lumbung Digital", startDate: "Jan 2026", endDate: "Apr 2026", detail: `${filler("shared")}\nBuilt price reports in Excel and SQL for 35 sellers\nPresented results to the category team` }),
  fact({ title: "Operations Intern", organization: "Lumbung Digital", startDate: "Jul 2025", endDate: "Dec 2025", detail: filler("supplier") }),
  ...Array.from({ length: 12 }, (_, i) => fact({ title: "Event Volunteer", organization: `Example Festival ${"ABCDEFGHIJKL"[i]}`, startDate: `Mar ${2012 + i}`, endDate: `Apr ${2012 + i}`, detail: [filler("ticket"), filler("stage"), filler("guest")].join("\n") })),
  fact({ kind: "education", title: "Bachelor of Economics", organization: "Universitas Contoh", startDate: "Aug 2023", endDate: "Aug 2027", detail: "CGPA: 3.60/4.00" }),
  fact({ kind: "leadership", title: "Judge for Example Pitch", endDate: "2025" }),
  fact({ kind: "award", title: "[National] 1st Winner", organization: "Example Case Competition", endDate: "2025" }),
  fact({ kind: "certification", title: "Data Certificate", organization: "Example Board", startDate: "2024", endDate: "2029" }),
  ...["Notion", "Excel", "SQL"].map((title) => fact({ kind: "skill", title, sourceQuote: "Tools: Notion, Excel, SQL" })),
  fact({ kind: "skill", title: "English (Fluent)", sourceQuote: "Tools: X | Languages: English (Fluent)" }),
];
const job: TruthJob = { title: "Business Analyst", company: "Northgate", description: "Requirements\n- Strong Excel and SQL skills\n- Able to present findings to clients", skills: [] };
const make = (template: CvTemplate, more: { previous?: CvContent; facts?: TailorFact[] } = {}) => tailor({ person: { fullName: "Rani Pratiwi", contactLine: "rani@example.com" }, facts, job, template, today: TODAY, ...more });
const all = (c: CvContent) => c.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets.map((b) => plainText(b.text))));

describe("tailoring by rules", () => {
  it.each([["one_page", 1], ["two_page", 2]] as const)("%s fits, passes the truth check, and lists what it left out", (template, pages) => {
    const { content, leftOut } = make(template);
    const fit = fitCv(content, template);
    expect(fit.over).toBe(false);
    expect(fit.pages.length).toBeLessThanOrEqual(pages);
    expect(cvContentSchema.safeParse(content).success).toBe(true);
    expect(blocks(checkTruth({ content, facts, job, today: TODAY }))).toEqual([]);
    if (template === "one_page") expect(leftOut.length).toBeGreaterThan(0);
    // Nothing disappears without being listed.
    const kept = new Set(content.sections.flatMap((s) => s.entries.flatMap((e) => [...e.factIds, ...e.bullets.flatMap((b) => b.factIds)])));
    for (const f of facts.filter((x) => !kept.has(x.id))) expect(leftOut.some((l) => l.kind === "entry" && l.text.includes(f.title))).toBe(true);
  });
  it("puts the lines the job asks for first and changes no words", () => {
    const { content } = make("one_page");
    const analyst = content.sections[0]!.entries[0]!;
    expect(analyst.heading).toBe("Data Analyst Intern");
    expect(plainText(analyst.bullets[0]!.text)).toBe("Built price reports in Excel and SQL for 35 sellers");
    const source = facts.map((f) => f.detail).join("\n");
    for (const line of all(content).filter((l) => !/^(?:Tools|Languages):/.test(l))) expect(source).toContain(line);
    for (const s of content.sections) for (const e of s.entries) for (const b of e.bullets) expect(b.factIds.length).toBeGreaterThan(0);
  });
  it("keeps the degree, groups skills under their labels, and prints a certificate as finished", () => {
    const { content } = make("one_page");
    expect(content.sections.find((s) => s.title === "Education")!.entries[0]!.dates).toBe("Aug 2023 – Expected Aug 2027");
    const skills = content.sections.at(-1)!;
    expect(skills).toMatchObject({ title: "Skills and certification", layout: "labels" });
    expect(skills.entries[0]!.bullets.map((b) => b.text)).toEqual(["Tools: Excel, SQL, Notion", "Languages: English (Fluent)"]);
    expect(skills.entries[1]).toMatchObject({ heading: "Data Certificate", dates: "2024 – 2029" });
  });
  it("gives the same answer twice", () => {
    const shape = (c: CvContent) => JSON.stringify(c).replace(/"id":"[^"]+"/g, "");
    expect(shape(make("one_page").content)).toBe(shape(make("one_page").content));
  });
  it("takes contact details, places and a supported summary from the person's last CV", () => {
    const base = make("one_page").content;
    base.contactLine = "Bandung | rani@example.com | +62 811 0000 000";
    base.sections[0]!.entries[0]!.place = "Jakarta";
    base.summary = { text: "Built price reports in Excel", factIds: [facts[0]!.id] };
    const next = make("two_page", { previous: base }).content;
    expect(next.contactLine).toBe(base.contactLine);
    // Same words, with bold on what this job asks for.
    expect(next.summary).toEqual({ text: "Built price reports in **Excel**", factIds: base.summary.factIds });
    expect(next.sections.flatMap((s) => s.entries).find((e) => e.heading === "Data Analyst Intern")!.place).toBe("Jakarta");
    base.summary = { text: "Built 900 reports", factIds: [facts[0]!.id] };
    expect(make("two_page", { previous: base }).content.summary.text).toBe("");
  });
});

describe("nothing goes missing without a word", () => {
  it("keeps the lines this job asks for when a fact has too many, and lists the others", () => {
    const detail = [...Array.from({ length: 15 }, (_, i) => `Helped the office with task ${String.fromCharCode(65 + i)}`), "Built price reports in Excel"].join("\n");
    const many = [{ ...facts[0]!, id: "00000000-0000-4000-8000-000000000001", detail }];
    const { content, leftOut } = tailor({ person: { fullName: "Rani", contactLine: "r@example.com" }, facts: many, job, template: "standard", today: "2026-12-26" });
    const lines = content.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets.map((b) => b.text.replaceAll("**", ""))));
    expect(lines).toHaveLength(12);
    expect(lines).toContain("Built price reports in Excel");
    expect(leftOut.filter((l) => l.kind === "line")).toHaveLength(4);
  });
});

describe("what to leave out", () => {
  it("offers nothing when the CV fits, and only as much as needed when it does not", () => {
    const { content } = make("standard");
    const cuts = proposeCuts(content, "one_page", scorerFor(job))!;
    expect(cuts.length).toBeGreaterThan(0);
    expect(cuts.map((c) => c.text)).not.toContain("Built price reports in Excel and SQL for 35 sellers");
    expect(fitCv(without(content, cuts.map((c) => c.id)), "one_page").over).toBe(false);
    for (const c of cuts) expect(fitCv(without(content, cuts.filter((x) => x !== c).map((x) => x.id)), "one_page").over).toBe(true);
    expect(proposeCuts(make("one_page").content, "one_page", scorerFor(job))).toEqual([]);
  });
  it("says so when no choice of lines is enough", () => {
    const { content } = make("one_page");
    const skills = content.sections.at(-1)!.entries[0]!;
    skills.bullets = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, text: `Group ${i}: ${"word ".repeat(95)}`, factIds: [] }));
    content.sections.push({ ...content.sections.at(-1)!, id: "more", entries: [{ ...skills, id: "more-e", bullets: skills.bullets.map((b) => ({ ...b, id: `y${b.id}` })) }] });
    expect(proposeCuts(content, "one_page", scorerFor(job))).toBeNull();
  });
});

it("marks results and requested skills in bold, on whole words", () => {
  const scorer = scorerFor(job);
  expect(emphasise("In 2023 used SQL and PostgreSQL to cut costs by 23% for 3 teams", scorer)).toBe("In 2023 used **SQL** and PostgreSQL to cut costs by **23%** for 3 teams");
  expect(emphasise("Already **marked** 20%", scorer)).toBe("Already **marked** 20%");
});

describe("differences", () => {
  const { content } = make("two_page");
  it("sees no change in a copy, in bold, or in other groups of skills", () => {
    const copy = structuredClone(content);
    copy.sections[1]!.entries[0]!.bullets[0]!.text = plainText(copy.sections[1]!.entries[0]!.bullets[0]!.text);
    copy.sections.at(-1)!.entries[0]!.bullets[0]!.text = "Notion, SQL, Excel";
    expect(diffContent(content, copy)).toMatchObject({ leftOut: [], added: [], changed: [] });
  });
  it("tells left out, reworded and new apart", () => {
    const next = structuredClone(content);
    const e = next.sections.find((s) => s.title === "Professional experience")!.entries[0]!;
    const [first, second] = e.bullets;
    e.bullets = [{ ...first!, id: "other", text: `${plainText(first!.text)} each week` }, { id: "new", text: "Something else entirely", factIds: [] }, ...e.bullets.slice(2)];
    const diff = diffContent(content, next);
    expect(diff.changed).toEqual([{ before: plainText(first!.text), after: `${plainText(first!.text)} each week`, where: "Data Analyst Intern, Lumbung Digital" }]);
    expect(diff.leftOut.map((l) => l.text)).toEqual([plainText(second!.text)]);
    expect(diff.added.map((l) => l.text)).toEqual(["Something else entirely"]);
  });
});
