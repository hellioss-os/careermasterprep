import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { printedLines } from "@/lib/cv/content";
import type { CvContent } from "@/lib/domain/cv";
import { lostLines, renderCv } from "@/server/cv/export";
import { docxText, pdfText } from "@/server/documents/extract";

const bullets = (n: number, text: string) => Array.from({ length: n }, (_, i) => ({ id: `b${i}`, text: `${text} (${i + 1})`, factIds: [] }));
const cv = (change: Partial<CvContent> = {}): CvContent => ({
  fullName: "Zoë Łukasz Nguyễn Şahin",
  contactLine: "Jakarta | zoe@example.com | +62 812 0000 0000",
  summary: { text: "Mahasiswa manajemen tahun akhir yang menyukai analisis – “ringkas & jelas” < 2 halaman >.", factIds: [] },
  sections: [
    {
      id: "s1",
      title: "Pengalaman & Organisasi",
      entries: [
        {
          id: "e1",
          heading: "Analis Bisnis Magang untuk Program Transformasi Operasional dan Strategi Harga di Seluruh Wilayah Indonesia Timur",
          organization: "PT Maju Jaya, Kota Yogyakarta",
          dates: "Agustus 2023 – Expected Agustus 2027",
          factIds: [],
          bullets: [...bullets(2, "Efficient workflow: menghemat Rp 1.500.000 (25%) — office fit, 3 × lebih cepat, naïve café €500"), { id: "blank", text: "  ", factIds: [] }],
        },
        { id: "e2", heading: "", organization: "Only an organisation", dates: "", factIds: [], bullets: [] },
        { id: "e3", heading: "", organization: "", dates: "", factIds: [], bullets: [{ id: "u", text: `https://example.com/${"a".repeat(150)}`, factIds: [] }] },
      ],
    },
    { id: "s2", title: "Empty section", entries: [] },
  ],
  ...change,
});

describe("export", () => {
  it("keeps every line in the PDF, with accents, ligatures and long words", { timeout: 30_000 }, async () => {
    const { bytes, pageCount } = await renderCv(cv(), "pdf");
    const { text } = await pdfText(bytes);
    expect(pageCount).toBe(1);
    expect(text).toContain("Zoë Łukasz Nguyễn Şahin");
    expect(text).toContain("Efficient workflow");
    expect(text).not.toContain("Empty section");
  });
  it("counts the pages of a long PDF", { timeout: 30_000 }, async () => {
    const long = cv();
    long.sections[0]!.entries = Array.from({ length: 12 }, (_, i) => ({ ...long.sections[0]!.entries[0]!, id: `x${i}`, bullets: bullets(8, "A long enough line about the work that was done to fill the page with words") }));
    expect((await renderCv(long, "pdf")).pageCount).toBeGreaterThan(2);
  });
  it("makes a DOCX with real headings and a real list", { timeout: 30_000 }, async () => {
    const { bytes } = await renderCv(cv(), "docx");
    const xml = await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string");
    expect(xml).toContain('w:val="Heading1"');
    expect(xml).toContain("<w:numPr>");
    expect(await docxText(bytes)).toContain("• Efficient workflow");
  });
  it("refuses characters the PDF font cannot show, and still makes the DOCX", async () => {
    await expect(renderCv(cv({ fullName: "陈伟" }), "pdf")).rejects.toThrow("Export as DOCX instead");
    expect((await renderCv(cv({ fullName: "陈伟" }), "docx")).bytes.length).toBeGreaterThan(1000);
  });
  it("refuses an empty CV", async () => {
    await expect(renderCv({ fullName: "", contactLine: "", summary: { text: "", factIds: [] }, sections: [] }, "pdf")).rejects.toThrow("empty");
  });
  it("notices a line that went missing, and looks past line breaks", () => {
    const lines = printedLines(cv());
    expect(lostLines(cv(), lines.join("\n").replace(/ /g, "\n"))).toEqual([]);
    expect(lostLines(cv(), lines.filter((l) => !l.startsWith("PT Maju")).join("\n"))).toEqual(["PT Maju Jaya, Kota Yogyakarta"]);
  });
});
