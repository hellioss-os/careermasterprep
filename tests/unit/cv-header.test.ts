import { describe, expect, it } from "vitest";
import { readHeader, supportedSummary } from "@/lib/cv/header";

const me = { email: "rani@example.com", fullName: "Rani Contoh Putri" };
const read = (text: string, who = me) => readHeader(text, who);
const facts = [
  { id: "a", kind: "experience" as const, title: "Research Intern", organization: "Lintas Advisory", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Interviewed 14 shop owners. Built weekly sales reports in Excel." },
  { id: "b", kind: "education" as const, title: "Bachelor of Economics", organization: "Universitas Contoh", startDate: "2022", endDate: "2023", detail: "" },
];
const SUMMARY = "Final-year Economics student with two internships in market research. Interviewed 14 shop owners at Lintas\nAdvisory and built sales reports in Excel. Raised revenue by 35% in one month.";

describe("the top of the person's own CV", () => {
  it("gives the contact details and the opening paragraph", () => {
    const h = read(`RANI CONTOH PUTRI\nBandung | | +62 800 0000 0000 | rani@example.com | linkedin.com/in/example-rani | portfolio\n${SUMMARY}\nEDUCATION\nUNIVERSITAS CONTOH`);
    expect(h.contactLine).toBe("Bandung | +62 800 0000 0000 | rani@example.com | linkedin.com/in/example-rani");
    expect(h.summary).toMatch(/^Final-year Economics student .* Lintas Advisory and built .* in one month\.$/);
  });
  it("reads details on several lines, with labels, and a summary under its own heading", () => {
    const h = read(`Rani Contoh Putri\nJakarta & Singapore\nEmail: rani@example.com\nPhone: +62 800 0000 0000\nSUMMARY\n${SUMMARY}\nEXPERIENCE\nIntern`);
    expect(h.contactLine).toBe("rani@example.com | +62 800 0000 0000");
    expect(h.summary).toContain("market research");
    expect(h.summary).not.toMatch(/Intern$/);
  });
  it("accepts another address of theirs only right under their own name", () => {
    expect(read(`Rani Contoh Putri\nBandung | rani.work@example.com | +62 800 0000 0000\n${SUMMARY}\nEDUCATION`).contactLine).toBe("Bandung | rani.work@example.com | +62 800 0000 0000");
    expect(read(`Someone Else\nBandung | other@example.com | +62 800 0000 0000\n${SUMMARY}\nEDUCATION`)).toEqual({ contactLine: "", summary: "" });
  });
});

describe("other people's details stay out", () => {
  it("in a cover letter", () => {
    const letter = `Rani Contoh Putri\n26 December 2026\nMs Jane Smith, Example Employer\njane.smith@employer.example | +65 6123 4567\nDear Ms Smith,\n${SUMMARY}`;
    expect(read(letter).contactLine).toBe("");
    expect(read(`Ms Jane Smith\njane.smith@employer.example | +65 6123 4567\nDear Ms Smith,\n${SUMMARY}`)).toEqual({ contactLine: "", summary: "" });
  });
  it("in references, wherever they stand", () => {
    for (const heading of ["REFERENCES", "Referensi", "References:"]) {
      const h = read(`${heading}\nPak Budi, budi@employer.example, +62 811 1111 1111\nRani Contoh Putri\nrani@example.com | +62 800 0000 0000\nEDUCATION`);
      expect(h.contactLine).not.toMatch(/budi|811/);
    }
    expect(read(`Rani Contoh Putri\nrani@example.com | +62 800 0000 0000\nReferensi\nPak Budi | budi@employer.example | +62 811 1111 1111\nEDUCATION`).contactLine).toBe("rani@example.com | +62 800 0000 0000");
  });
  it("and so do numbers that are nobody's business", () => {
    const h = read("Rani Contoh Putri\nrani@example.com\nNIK 3174000000000000\nTempat, tanggal lahir: Bandung, 01-01-2004\nNo. HP orang tua: +62 811 1111 1111\nHP: +62 800 0000 0000\nEDUCATION");
    expect(h.contactLine).toBe("rani@example.com | +62 800 0000 0000");
  });
  it("and text from a second column", () => {
    const h = read("Rani Contoh Putri\nrani@example.com | GPA 3.8 of 4.00 and Dean's list award 2023 | +62 800 0000 0000\nEDUCATION");
    expect(h.contactLine).toBe("rani@example.com | +62 800 0000 0000");
  });
});

it("gives nothing when there is no header, and is quick on broken text", () => {
  expect(read("EXPERIENCE\nIntern at a company\nDid many things there that are long enough to look like a paragraph of text.")).toEqual({ contactLine: "", summary: "" });
  expect(read("")).toEqual({ contactLine: "", summary: "" });
  const t = performance.now();
  for (const line of ["@".repeat(599), "1 ".repeat(299), "(".repeat(599), "a.".repeat(299), "- ".repeat(299)]) read(Array.from({ length: 60 }, () => line).join("\n"));
  read(`${"1 ".repeat(100_000)}\n${"@".repeat(100_000)}`);
  expect(performance.now() - t).toBeLessThan(300);
});

describe("the sentences that hold", () => {
  const keep = (summary: string) => supportedSummary(summary, facts, undefined, "2026-12-26");
  it("keeps supported ones with their facts and leaves the rest out whole", () => {
    const r = keep("Interviewed 14 shop owners at Lintas Advisory and built sales reports in Excel. Raised revenue by 35% in one month.");
    expect(r.summary).toEqual({ text: "Interviewed 14 shop owners at Lintas Advisory and built sales reports in Excel.", factIds: ["a"] });
    expect(r.leftOut).toEqual(["Raised revenue by 35% in one month."]);
  });
  it.each([
    "I hold a valid work permit for Singapore and need no sponsorship.",
    "I am an award-winning strategist trusted by founders.",
    "I have a decade of consulting experience and worked with ministers and presidents.",
    "I am a British citizen and a chartered accountant with a security clearance.",
    "Over three years of leadership in shop research.",
    "Interviewed shop owners and advised presidents, ministers and royal families on national strategy.",
  ])("leaves out what no fact says: %s", (s) => expect(keep(s)).toEqual({ summary: { text: "", factIds: [] }, leftOut: [s] }));
  it("gives an empty summary without facts", () => {
    expect(supportedSummary("Interviewed 14 shop owners.", [], undefined, "2026-12-26").summary).toEqual({ text: "", factIds: [] });
  });
});
