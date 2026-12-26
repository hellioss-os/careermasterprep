import { describe, expect, it } from "vitest";
import { readHeader, supportedSummary } from "@/lib/cv/header";

const TEXT = `RANI CONTOH PUTRI
Bandung | | +62 800 0000 0000 | rani@example.com | linkedin.com/in/example-rani | portfolio
Final-year Economics student with two internships in market research. Interviewed 14 shop owners at Lintas
Advisory and built sales reports in Excel. Raised revenue by 35% in one month.
EDUCATION
UNIVERSITAS CONTOH
`;
const facts = [
  { id: "a", kind: "experience" as const, title: "Research Intern", organization: "Lintas Advisory", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Interviewed 14 shop owners. Built sales reports in Excel." },
  { id: "b", kind: "education" as const, title: "Bachelor of Economics", organization: "Universitas Contoh", startDate: "2022", endDate: "2023", detail: "" },
];

describe("the top of an uploaded CV", () => {
  it("gives the contact line and the opening paragraph as they were written", () => {
    const h = readHeader(TEXT);
    expect(h.contactLine).toBe("Bandung | +62 800 0000 0000 | rani@example.com | linkedin.com/in/example-rani | portfolio");
    expect(h.summary).toMatch(/^Final-year Economics student .* Lintas Advisory and built .* in one month\.$/);
  });
  it("reads a summary under its own heading, and contact details on several lines", () => {
    const h = readHeader(`Rani Contoh\nrani@example.com\n+62 800 0000 0000\nSUMMARY\n${"I study how small shops choose their suppliers and prices. ".repeat(2)}\nEXPERIENCE\nIntern`);
    expect(h.contactLine).toBe("rani@example.com | +62 800 0000 0000");
    expect(h.summary).toContain("small shops");
    expect(h.summary).not.toContain("Intern");
  });
  it("gives nothing when there is no header to read", () => {
    expect(readHeader("EXPERIENCE\nIntern at a company\nDid many things there that are long enough to look like a paragraph of text.")).toEqual({ contactLine: "", summary: "" });
    expect(readHeader("")).toEqual({ contactLine: "", summary: "" });
  });
  it("is quick on broken text", () => {
    const t = performance.now();
    readHeader(`${"1 ".repeat(100_000)}\n${"(".repeat(100_000)}`);
    readHeader(Array.from({ length: 50_000 }, () => "1 2 3 4 5 6 7 8 (").join("\n"));
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe("the sentences that hold", () => {
  it("keeps supported ones with their facts and leaves the rest out whole", () => {
    const r = supportedSummary("Interviewed 14 shop owners at Lintas Advisory and built sales reports in Excel. Raised revenue by 35% in one month.", facts, undefined, "2026-12-26", 6);
    expect(r.summary.text).toBe("Interviewed 14 shop owners at Lintas Advisory and built sales reports in Excel.");
    expect(r.summary.factIds).toEqual(["a"]);
    expect(r.leftOut).toEqual(["Raised revenue by 35% in one month."]);
  });
  it("gives an empty summary without facts", () => {
    expect(supportedSummary("Interviewed 14 shop owners.", [], undefined, "2026-12-26", 6).summary).toEqual({ text: "", factIds: [] });
  });
});
