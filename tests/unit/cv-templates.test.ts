import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { blocksOf } from "@/lib/cv/blocks";
import { fitCv, printedLines, textWidth, type Page } from "@/lib/cv/page";
import { TEMPLATES } from "@/lib/cv/templates";
import { runText, toggleBold } from "@/lib/cv/text";
import type { CvContent, CvEntry } from "@/lib/domain/cv";
import { renderCv } from "@/server/cv/export";
import { docxText, pdfText } from "@/server/documents/extract";

let n = 0;
const lines = (...texts: string[]) => texts.map((text) => ({ id: `b${n++}`, text, factIds: [] }));
const entry = (organization: string, heading: string, dates: string, more: Partial<CvEntry> = {}): CvEntry => ({ id: `e${n++}`, heading, organization, dates, factIds: [], bullets: [], ...more });
const long = "Prepared the weekly sales review for the **regional team** and explained the main changes in stock, price and demand to every store manager";
const cv = (): CvContent => ({
  fullName: "Rani Pratiwi",
  contactLine: "Bandung | rani@example.com | +62 811 0000 000 | [Portfolio](https://example.com/rani)",
  summary: { text: "Final-year student who worked in **pricing and research** at two companies. Looks for a first role in consulting, and enjoys clear writing, careful numbers and work with clients in several countries.", factIds: [] },
  sections: [
    {
      id: "s1",
      title: "Experience",
      entries: [
        entry("Lumbung Digital", "Data Analyst Intern", "Jan 2026 – Apr 2026", { place: "Jakarta, Indonesia", bullets: lines(long, "Cut corrections by **12%**") }),
        entry("Lumbung Digital", "Operations Intern", "Jul 2025 – Dec 2025", { bullets: lines("Answered questions from 60 sellers") }),
        entry("Kopi Pelangi", "Brand Assistant", "Feb 2024 – May 2024", { bullets: lines("Ran tasting days in 6 outlets") }),
      ],
    },
    { id: "s2", title: "Projects & Ventures", entries: [entry("Example Stand", "Founder", "2023", { bullets: lines("Sold 300 cups") })] },
    { id: "s3", title: "Education", entries: [entry("Universitas Contoh, Faculty of Business", "Bachelor of Economics", "Aug 2022 – Expected Jun 2027", { bullets: lines("CGPA: 3.60/4.00") })] },
    { id: "s4", title: "Honors and awards", entries: [entry("Example Challenge", "Finalist", "2025")] },
    { id: "s5", title: "Projects", layout: "line", entries: [entry("", "Market entry case", "", { url: "https://example.com/case" }), entry("", "Survey dashboard", "")] },
    { id: "s6", title: "Skills", entries: [entry("", "", "", { bullets: lines("Tools: Excel, SQL", "Tools: Python", "Languages: English (Fluent)") })] },
  ],
});
const find = (pages: Page[], text: string) => pages.flatMap((p) => p.lines).find((l) => runText(l.pieces).includes(text))!;

describe("one page template", () => {
  const fit = fitCv(cv(), "one_page");
  const spec = TEMPLATES.one_page;
  it("has the measured geometry", () => {
    const name = find(fit.pages, "Rani Pratiwi");
    const left = name.pieces[0]!.x;
    const right = name.pieces.at(-1)!.x + name.pieces.at(-1)!.width;
    expect(name.y).toBe(46.8);
    expect(left + right).toBeCloseTo(28.5 + 566.2, 1);
    expect(find(fit.pages, "EXPERIENCE").pieces[0]).toMatchObject({ x: 28.5, size: 11, bold: true });
    expect(fit.pages[0]!.rules[0]).toMatchObject({ x1: 28.5, x2: 566.2, width: 2 });
    expect(find(fit.pages, "Prepared the weekly").pieces.map((p) => p.x).slice(0, 2)).toEqual([36.6, 47.4]);
    expect(fit.setting).toEqual({ tight: 0, body: 9.5 });
  });
  it("puts the place beside the employer, the dates in italics beside the role, and names an employer once", () => {
    const org = find(fit.pages, "Lumbung Digital");
    expect(runText(org.pieces)).toBe("Lumbung DigitalJakarta, Indonesia");
    const role = find(fit.pages, "Data Analyst Intern");
    expect(role.pieces.at(-1)).toMatchObject({ text: "Jan 2026 – Apr 2026", italic: true });
    expect(role.pieces.at(-1)!.x + role.pieces.at(-1)!.width).toBeCloseTo(spec.dateRight, 5);
    expect(printedLines(cv(), "one_page").filter((l) => l === "Lumbung Digital")).toHaveLength(1);
  });
  it("prints a venture on one line, a degree in italics, awards as a list and skills with labels", () => {
    expect(printedLines(cv(), "one_page")).toEqual(
      expect.arrayContaining(["Example Stand  ·  Founder", "Finalist (2025): Example Challenge", "Tools: Excel, SQL, Python", "Languages: English (Fluent)", "Market entry case\u00a0| Survey dashboard"]),
    );
    expect(find(fit.pages, "Bachelor of Economics").pieces[0]!.italic).toBe(true);
  });
  it("links only web addresses", () => {
    const contact = blocksOf(cv(), "one_page").find((b) => b.kind === "contact")!;
    expect(contact.runs.filter((r) => r.link)).toEqual([{ text: "Portfolio", link: "https://example.com/rani", underline: true }]);
    const odd = cv();
    odd.contactLine = "[x](javascript:alert(1)) | www.example.com";
    odd.sections[4]!.entries[0]!.url = "javascript:alert(1)";
    expect(blocksOf(odd, "one_page").flatMap((b) => b.runs.flatMap((r) => r.link ?? []))).toEqual(["https://www.example.com"]);
  });
});

describe("two page template", () => {
  const fit = fitCv(cv(), "two_page");
  it("has capitals, underlined roles and dates beside the employer unless there are several roles", () => {
    expect(find(fit.pages, "RANI PRATIWI").y).toBe(43.3);
    expect(runText(find(fit.pages, "Kopi Pelangi").pieces)).toBe("Kopi PelangiFeb 2024 – May 2024");
    expect(runText(find(fit.pages, "Data Analyst Intern").pieces)).toBe("Data Analyst InternJan 2026 – Apr 2026");
    expect(find(fit.pages, "Brand Assistant").pieces[0]).toMatchObject({ x: 48.6, bold: true, italic: true, underline: true });
  });
  it("justifies full lines and keeps the last one loose", () => {
    const page = fit.pages[0]!;
    const at = page.lines.findIndex((l) => runText(l.pieces).startsWith("●Prepared"));
    const end = (i: number) => page.lines[i]!.pieces.at(-1)!.x + page.lines[i]!.pieces.at(-1)!.width;
    expect(end(at)).toBeCloseTo(561, 3);
    expect(end(at + 1)).toBeLessThan(500);
  });
  it("does not stretch a short CV over two pages", () => {
    expect(fit.pages).toHaveLength(1);
    expect(fit.over).toBe(false);
  });
});

describe("fitting", () => {
  const filled = (count: number): CvContent => {
    const c = cv();
    c.sections[0]!.entries = Array.from({ length: count }, (_, i) => entry(`Company ${i}`, "Analyst Intern", `Jan ${2010 + i} – Feb ${2010 + i}`, { bullets: lines(long, long) }));
    return c;
  };
  it("takes space before size, and never goes below the floor", () => {
    const seen = Array.from({ length: 14 }, (_, i) => fitCv(filled(i), "one_page"));
    expect(seen.some((f) => f.setting.tight > 0 && f.setting.body === 9.5 && !f.over)).toBe(true);
    expect(seen.some((f) => f.setting.body < 9.5 && !f.over)).toBe(true);
    expect(seen.every((f) => f.setting.body >= 9 && (f.setting.body === 9.5 || f.setting.tight === 1))).toBe(true);
    expect(seen.at(-1)!.over).toBe(true);
    for (const f of seen.filter((s) => !s.over)) expect(f.pages.at(-1)!.lines.at(-1)!.y).toBeLessThanOrEqual(TEMPLATES.one_page.lastBaseline);
    expect(fitCv(filled(20), "two_page").setting.body).toBe(9.5);
  });
  it("refuses to export what does not fit instead of cutting it", async () => {
    await expect(renderCv(filled(13), "pdf", "one_page")).rejects.toThrow("does not fit on one page");
    await expect(renderCv(filled(13), "docx", "one_page")).rejects.toThrow("does not fit on one page");
  });
  it("keeps a heading with what follows it", () => {
    for (let i = 5; i < 14; i++) for (const page of fitCv(filled(i), "two_page").pages) expect(page.lines.at(-1)!.heading).toBeUndefined();
  });
});

describe("files", () => {
  it.each(["one_page", "two_page", "standard"] as const)("%s keeps every line in reading order, in both formats", { timeout: 60_000 }, async (template) => {
    const pdf = await renderCv(cv(), "pdf", template);
    expect(pdf.pageCount).toBe(fitCv(cv(), template).pages.length);
    const { text } = await pdfText(pdf.bytes);
    expect(text).not.toContain("**");
    const heading = template === "standard" ? "Experience" : "EXPERIENCE";
    expect(text.split("\n")).toContain(heading);
    const docx = await renderCv(cv(), "docx", template);
    expect((await docxText(docx.bytes)).split("\n")).toContain(heading);
  });
  it("makes a DOCX with tab stops, borders, styles, lists and links", async () => {
    const zip = await JSZip.loadAsync((await renderCv(cv(), "docx", "two_page")).bytes);
    const xml = await zip.file("word/document.xml")!.async("string");
    for (const part of ['w:val="Heading1"', 'w:val="Heading2"', 'w:val="CvRole"', '<w:tab w:val="right"', "<w:numPr>", "<w:hyperlink", 'w:lineRule="exact"', 'w:jc w:val="both"']) expect(xml).toContain(part);
    expect(await zip.file("word/styles.xml")!.async("string")).toContain("<w:pBdr>");
  });
});

it("measures text like the font file", () => {
  // Arial: a space is 569 and a zero 1139 of 2048 units.
  expect(textWidth("0 0", "regular", 10)).toBeCloseTo((10 * (1139 * 2 + 569)) / 2048, 6);
});

describe("bold button", () => {
  const press = (text: string, part: string) => {
    const from = text.indexOf(part);
    return toggleBold(text, from, from + part.length);
  };
  it("adds and removes the markers", () => {
    expect(press("Cut costs by 12% in May", "12%").text).toBe("Cut costs by **12%** in May");
    expect(press("Cut costs by **12%** in May", "12%").text).toBe("Cut costs by 12% in May");
    expect(press("Cut costs by **12%** in May", "**12%**").text).toBe("Cut costs by 12% in May");
  });
  it("joins with bold that is already there, and keeps the selection", () => {
    const next = press("Cut **costs** by 12%", "costs** by");
    expect(next.text).toBe("Cut **costs by** 12%");
    expect(next.text.slice(next.from, next.to)).toBe("costs by");
    expect(toggleBold("abc", 1, 1).text).toBe("abc");
  });
});
