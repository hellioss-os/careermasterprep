import { describe, expect, it } from "vitest";
import type { FactInput } from "@/lib/ai/types";
import { cleanContent, contentFromFacts, copyContent, filterFactLinks } from "@/lib/cv/content";
import { printedLines } from "@/lib/cv/page";
import { checkTruth, type TruthJob } from "@/lib/cv/truth";
import { cvContentSchema, type CvContent, type CvEntry } from "@/lib/domain/cv";

const TODAY = "2026-12-26";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const fact = (n: number, f: Partial<FactInput>): FactInput => ({ id: id(n), kind: "experience", title: "", organization: "", startDate: "", endDate: "", detail: "", ...f });

const intern = fact(1, { title: "Business Analyst Intern", organization: "PT Maju Jaya", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Supported a pricing review of 40 stores in Excel.\nCut reporting time by 25%." });
const degree = fact(2, { kind: "education", title: "Bachelor of Management", organization: "Universitas Contoh", startDate: "Aug 2023", endDate: "Expected Aug 2027", detail: "GPA 3.75 of 4.00" });
const club = fact(3, { kind: "leadership", title: "President", organization: "Consulting Club", startDate: "2024", endDate: "2025", detail: "Led a team of 12 members" });
const excel = fact(4, { kind: "skill", title: "Microsoft Excel" });
const sql = fact(5, { kind: "skill", title: "SQL" });
const facts = [intern, degree, club, excel, sql];

const entry = (e: Partial<CvEntry>): CvEntry => ({ id: "e1", heading: "", organization: "", dates: "", factIds: [], bullets: [], ...e });
const cv = (title: string, ...entries: CvEntry[]): CvContent => ({ fullName: "A", contactLine: "", summary: { text: "", factIds: [] }, sections: [{ id: "s1", title, entries }] });
const internEntry = (text: string, factIds = [intern.id]) =>
  cv("Experience", entry({ heading: intern.title, organization: intern.organization, dates: "Jun 2025 – Aug 2025", factIds: [intern.id], bullets: [{ id: "b1", text, factIds }] }));
const check = (content: CvContent, job?: TruthJob) => checkTruth({ content, facts, job, today: TODAY });
const codes = (content: CvContent, job?: TruthJob) => check(content, job).map((i) => `${i.level}:${i.code}:${i.targetId}`);
const bullet = (text: string, factIds?: string[], job?: TruthJob) => codes(internEntry(text, factIds), job);

describe("sources", () => {
  it("passes a line that says what its fact says", () => {
    expect(bullet("Supported a pricing review of 40 stores using Excel")).toEqual([]);
    expect(bullet("Cut reporting time by 25 percent")).toEqual([]);
  });
  it("blocks a line, an entry and a summary with no fact", () => {
    expect(bullet("Did good work", [])).toEqual(["block:no_source:b1"]);
    expect(codes(cv("Experience", entry({ heading: "Analyst" })))).toEqual(["block:no_source:e1"]);
    expect(codes({ ...cv("Experience"), summary: { text: "Curious student", factIds: [] } })).toEqual(["block:no_source:summary"]);
  });
  it("blocks a fact that is not one of the confirmed ones, even next to a good one", () => {
    expect(bullet("Did good work", [id(99)])).toEqual(["block:unknown_source:b1"]);
    expect(bullet("Did good work", [intern.id, id(99)])).toEqual(["block:unknown_source:b1"]);
  });
  it("ignores empty lines", () => expect(codes(cv("Experience", entry({ bullets: [{ id: "b1", text: " ", factIds: [] }] })))).toEqual([]));
});

describe("numbers", () => {
  it("blocks a bigger number and names it", () => {
    const [issue] = check(internEntry("Supported a pricing review of 60 stores"));
    expect(issue).toMatchObject({ level: "block", code: "number_not_in_source", targetId: "b1" });
    expect(issue!.message).toContain("“60”");
  });
  it("does not accept a number from a fact that is not cited", () => expect(bullet("Worked with 12 colleagues")).toEqual(["block:number_not_in_source:b1"]));
  it("blocks numbers in a section title", () => expect(codes(cv("Experience with 500 clients"))).toEqual(["block:number_not_in_source:s1"]));
});

describe("names and dates", () => {
  const as = (e: Partial<CvEntry>) => codes(cv("Experience", entry({ heading: intern.title, organization: intern.organization, dates: "June 2025 - August 2025", factIds: [intern.id], ...e })));
  it("accepts the same facts written another way", () => {
    expect(as({})).toEqual([]);
    expect(as({ heading: "PT Maju Jaya", organization: "business analyst intern" })).toEqual([]);
    expect(as({ dates: "" })).toEqual([]);
  });
  it.each([
    ["title", { heading: "Business Analyst" }],
    ["employer", { organization: "PT Maju Jaya Group" }],
    ["dates", { dates: "May 2025 – Aug 2025" }],
    ["vaguer dates", { dates: "2025" }],
  ])("blocks a changed %s", (_, change) => expect(as(change)).toEqual(["block:identity_mismatch:e1"]));
  it("does not mix a title from one fact with an employer from another", () => {
    expect(as({ heading: "President", factIds: [intern.id, club.id], dates: "" })).toEqual(["block:identity_mismatch:e1"]);
  });
  it("blocks an employer, a degree or an honour named in a line but not in its facts", () => {
    expect(bullet("Supported a pricing review at Unilever")).toEqual(["block:identity_mismatch:b1"]);
    expect(bullet("Supported a pricing review for PT Lain Sekali")).toEqual(["block:identity_mismatch:b1"]);
    expect(bullet("Supported a pricing review while finishing an MBA")).toEqual(["block:identity_mismatch:b1"]);
    expect(bullet("Studied cum laude", [degree.id])).toEqual(["block:identity_mismatch:b1"]);
  });
  it("accepts names the facts have", () => expect(bullet("Supported a pricing review at PT Maju Jaya")).toEqual([]));
});

describe("skills", () => {
  const skills = (text: string, factIds = [excel.id, sql.id]) => codes(cv("Skills", entry({ bullets: [{ id: "b1", text, factIds }] })));
  it("accepts confirmed skills under another name", () => {
    expect(skills("Excel, SQL")).toEqual([]);
    expect(skills("Tools: MS Excel (pivot work), SQL")).toEqual([]);
  });
  it("blocks a skill in no confirmed fact", () => {
    expect(skills("Excel, Python")).toEqual(["block:skill_not_in_facts:b1"]);
    expect(skills("Excel, underwater basket weaving")).toEqual(["block:skill_not_in_facts:b1"]);
    expect(bullet("Supported a pricing review in Tableau")).toEqual(["block:skill_not_in_facts:b1"]);
  });
  it("does not take everyday words for tools", () => {
    expect(checkTruth({ content: internEntry("Supported a review and helped others excel, given the notion of an agile team"), facts: [{ ...intern, detail: "Supported a review" }], today: TODAY })).toEqual([]);
  });
  it("blocks a level the fact does not give", () => expect(skills("Advanced Excel")).toEqual(["block:skill_not_in_facts:b1"]));
  it("blocks a skill from the job post that no fact has", () => {
    expect(bullet("Supported a review with stakeholder mapping", undefined, { title: null, company: null, description: "", skills: ["Stakeholder mapping"] })).toEqual(["block:skill_not_in_facts:b1"]);
  });
  it("allows a plain label over a list of skills", () => {
    expect(codes(cv("Skills", entry({ heading: "Tools", bullets: [{ id: "b1", text: "Excel", factIds: [excel.id] }] })))).toEqual([]);
  });
});

describe("unfinished study", () => {
  const study = (dates: string, text = "") => codes(cv("Education", entry({ heading: degree.title, organization: degree.organization, dates, factIds: [degree.id], bullets: text ? [{ id: "b1", text, factIds: [degree.id] }] : [] })));
  it("must be marked", () => {
    expect(study("Aug 2023 – Aug 2027")).toEqual(["block:unfinished_not_marked:e1"]);
    expect(study("Aug 2023 – Expected Aug 2027")).toEqual([]);
    expect(study("Expected Aug 2027")).toEqual([]);
    expect(study("")).toEqual(["block:unfinished_not_marked:e1"]);
  });
  it("must not read as finished in a line", () => expect(study("Expected Aug 2027", "Graduated with GPA 3.75")).toEqual(["block:unfinished_not_marked:b1"]));
});

describe("warnings", () => {
  it("warns when a verb claims more than the fact", () => {
    const [issue] = check(internEntry("Led a pricing review of 40 stores"));
    expect(issue).toMatchObject({ level: "warn", code: "overclaimed_role" });
    expect(issue!.message).toContain("supported");
    expect(bullet("Led a team of 12 members", [club.id])).toEqual([]);
    expect(bullet("Reviewed sales leads and leading indicators")).toEqual([]);
  });
  const job = { title: "Associate Consultant", company: "Northgate Advisory", description: "You will structure complex problems and communicate clearly with senior clients at Northgate Advisory. Excel and SQL are used daily." };
  it("warns on five words in a row from the job post", () => {
    expect(bullet("Learned to structure complex problems and communicate clearly", undefined, job)).toEqual(["warn:copied_from_job:b1"]);
    expect(bullet("Structured problems and spoke clearly with clients", undefined, job)).toEqual([]);
  });
  it("does not count names, or words the person's own fact already had", () => {
    expect(checkTruth({ content: internEntry("Structure complex problems and communicate clearly"), facts: [{ ...intern, detail: "Structure complex problems and communicate clearly" }], job, today: TODAY })).toEqual([]);
  });
});

describe("bold and places", () => {
  it("looks past the bold markers", () => {
    expect(bullet("Supported a pricing review of **40** stores in Ex**cel**")).toEqual([]);
    expect(bullet("Supported a pricing review of 4**00** stores")).toEqual(["block:number_not_in_source:b1"]);
  });
  it("asks to check a place the fact does not have", () => {
    const at = (place: string) => codes(cv("Experience", entry({ heading: intern.title, organization: intern.organization, dates: "Jun 2025 – Aug 2025", place, factIds: [intern.id] })));
    expect(at("Bandung")).toEqual(["warn:identity_mismatch:e1"]);
    expect(at("")).toEqual([]);
  });
  it("does not call a certificate unfinished because it expires later", () => {
    const board = fact(9, { kind: "certification", title: "Data Certificate", organization: "Board", startDate: "2024", endDate: "2029" });
    const course = { ...board, startDate: "Nov 2026", endDate: "Feb 2027" };
    const run = (f: FactInput) => checkTruth({ content: cv("Certifications", entry({ heading: f.title, organization: f.organization, dates: `${f.startDate} – ${f.endDate}`, factIds: [f.id] })), facts: [f], today: TODAY }).map((i) => i.code);
    expect(run(board)).toEqual([]);
    expect(run(course)).toEqual(["unfinished_not_marked"]);
  });
});

describe("a draft from facts", () => {
  const draft = contentFromFacts({ fullName: "Ayu Lestari", contactLine: "ayu@example.com" }, facts, TODAY);
  it("passes its own check and fits the schema", () => {
    expect(check(draft)).toEqual([]);
    expect(cvContentSchema.safeParse(draft).success).toBe(true);
    expect(draft.sections.map((s) => s.title)).toEqual(["Education", "Experience", "Leadership", "Skills"]);
  });
  it("passes for unfinished study with every kind of end date", () => {
    for (const endDate of ["Aug 2027", "2027", "Present", "Expected Aug 2027"]) {
      expect(checkTruth({ content: contentFromFacts({ fullName: "", contactLine: "" }, [{ ...degree, endDate }], TODAY), facts, today: TODAY }).filter((i) => i.code === "unfinished_not_marked")).toEqual([]);
      const only = [{ ...degree, endDate }];
      expect(checkTruth({ content: contentFromFacts({ fullName: "", contactLine: "" }, only, TODAY), facts: only, today: TODAY })).toEqual([]);
    }
  });
  it("splits long details and stays inside the limits", () => {
    const long = contentFromFacts({ fullName: "", contactLine: "" }, [{ ...intern, detail: "word ".repeat(400) }], TODAY);
    expect(cvContentSchema.safeParse(long).success).toBe(true);
  });
  it("copies with new line ids and the same words", () => {
    const copy = copyContent(draft);
    expect(printedLines(copy)).toEqual(printedLines(draft));
    expect(copy.sections[0]!.id).not.toBe(draft.sections[0]!.id);
  });
  it("cleans characters no file can hold", () => {
    expect(cleanContent({ ...draft, fullName: "A\u0000yu\n Les\uD800tari\u200B" }).fullName).toBe("Ayu Lestari");
  });
  it("drops links on request", () => expect(check(filterFactLinks(draft, () => false)).every((i) => i.code === "no_source")).toBe(true));
});
