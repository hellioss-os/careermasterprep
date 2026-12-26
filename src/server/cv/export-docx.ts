import "server-only";
import { AlignmentType, BorderStyle, Document, HeadingLevel, LevelFormat, Packer, Paragraph, TabStopType, TextRun } from "docx";
import { printable } from "@/lib/cv/content";
import type { CvContent } from "@/lib/domain/cv";

/** A4 in twentieths of a point, with 2 cm margins at the sides. */
const PAGE = { width: 11906, height: 16838 };
const SIDE = 1134;
const TEXT_WIDTH = PAGE.width - 2 * SIDE;
const FONT = "Arial";

/** One column, real headings and a real list, so Word and applicant systems both read it. */
export async function renderDocx(content: CvContent): Promise<Uint8Array> {
  const cv = printable(content);
  const children: Paragraph[] = [];
  if (cv.fullName) children.push(new Paragraph({ style: "Title", children: [new TextRun(cv.fullName)] }));
  if (cv.contactLine) children.push(new Paragraph({ spacing: { after: 120 }, children: [new TextRun(cv.contactLine)] }));
  if (cv.summary.text) children.push(new Paragraph({ spacing: { before: 60, after: 60 }, children: [new TextRun(cv.summary.text)] }));

  for (const section of cv.sections) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(section.title)] }));
    for (const entry of section.entries) {
      // The first line that exists carries the dates at the right.
      const main = entry.heading || entry.organization;
      const second = entry.heading ? entry.organization : "";
      if (main || entry.dates) {
        children.push(
          new Paragraph({
            heading: main ? HeadingLevel.HEADING_2 : undefined,
            keepNext: Boolean(second || entry.bullets.length),
            tabStops: [{ type: TabStopType.RIGHT, position: TEXT_WIDTH }],
            children: [...(main ? [new TextRun(main)] : []), ...(entry.dates ? [new TextRun({ text: main ? `\t${entry.dates}` : entry.dates, bold: false })] : [])],
          }),
        );
      }
      if (second) children.push(new Paragraph({ keepNext: entry.bullets.length > 0, children: [new TextRun(second)] }));
      for (const bullet of entry.bullets) children.push(new Paragraph({ numbering: { reference: "bullets", level: 0 }, spacing: { before: 30 }, children: [new TextRun(bullet.text)] }));
    }
  }

  const document = new Document({
    creator: cv.fullName || "CV",
    lastModifiedBy: cv.fullName || "CV",
    title: cv.fullName ? `${cv.fullName} CV` : "CV",
    styles: {
      default: {
        document: { run: { font: FONT, size: 21 }, paragraph: { spacing: { line: 264 } } },
        title: { run: { font: FONT, size: 36, bold: true }, paragraph: { spacing: { after: 40 } } },
        heading1: {
          run: { font: FONT, size: 24, bold: true, color: "172B4D" },
          paragraph: { spacing: { before: 240, after: 80 }, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "172B4D", space: 2 } } },
        },
        heading2: { run: { font: FONT, size: 21, bold: true }, paragraph: { spacing: { before: 100 }, keepNext: true } },
      },
    },
    numbering: {
      config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 340, hanging: 227 } } } }] }],
    },
    sections: [{ properties: { page: { size: PAGE, margin: { top: 1020, bottom: 1020, left: SIDE, right: SIDE } } }, children }],
  });
  return new Uint8Array(await Packer.toBuffer(document));
}
