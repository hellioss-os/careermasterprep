import "server-only";
import { AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, LevelFormat, LineRuleType, Packer, Paragraph, TabStopType, TextRun, UnderlineType, type IParagraphOptions } from "docx";
import type { Block, BlockKind } from "@/lib/cv/blocks";
import { A4, measure, type Setting } from "@/lib/cv/page";
import { TEMPLATES } from "@/lib/cv/templates";
import type { Run } from "@/lib/cv/text";
import type { CvTemplate } from "@/lib/domain/preparation";

const FONT = "Arial";
/** Word counts distances in twentieths of a point and letters in half points. */
const twips = (pt: number) => Math.round(pt * 20);
const halves = (pt: number) => Math.round(pt * 2);
/** The part of the size that Arial keeps below the baseline. */
const DESCENT = 0.212;
/** Points between a heading and its line. */
const RULE_SPACE = 1;
const STYLE: Partial<Record<BlockKind, IParagraphOptions>> = {
  name: { style: "Title" },
  heading: { heading: HeadingLevel.HEADING_1 },
  org: { heading: HeadingLevel.HEADING_2 },
  role: { style: "CvRole" },
  bullet: { numbering: { reference: "bullet", level: 0 } },
  item: { numbering: { reference: "item", level: 0 } },
};

/** The same paragraphs and distances as the PDF, as real styles, tab stops, borders and lists that Word can edit. */
export async function renderDocx(blocks: Block[], template: CvTemplate, setting: Setting, name: string): Promise<Uint8Array> {
  const spec = TEMPLATES[template];
  const { style, gap } = measure(spec, setting);
  const color = (c: string) => c.slice(1);
  const textRun = (r: Run, size: number) =>
    new TextRun({
      text: r.text,
      // Said out loud either way, because heading styles are bold.
      bold: Boolean(r.bold),
      italics: Boolean(r.italic),
      size: halves(size),
      ...(r.underline ? { underline: { type: UnderlineType.SINGLE } } : {}),
      ...(r.link ? { color: color(spec.linkColor) } : {}),
    });
  const runs = (list: Run[], size: number) => list.map((r) => (r.link ? new ExternalHyperlink({ link: r.link, children: [textRun(r, size)] }) : textRun(r, size)));

  const paragraphs = blocks.map((b, i) => {
    const s = style(b.kind);
    const previous = blocks[i - 1];
    const next = blocks[i + 1]?.kind;
    // The distance between two baselines is the line height plus the space before. The part of a letter below its
    // baseline counts too, and so does the line under a heading.
    const before = previous ? Math.max(0, gap(previous.kind, b.kind) - s.pitch + DESCENT * (s.size - style(previous.kind).size) - (previous.kind === "heading" ? spec.rule.width + RULE_SPACE : 0)) : 0;
    const keepNext = b.kind === "heading" || ((b.kind === "org" || b.kind === "role") && (next === "role" || next === "bullet"));
    const right = b.right?.length ? b.right : null;
    const indent = s.dot === undefined ? { left: twips(s.x - spec.left) } : { left: twips(s.x - spec.left), hanging: twips(s.x - s.dot) };
    return new Paragraph({
      ...STYLE[b.kind],
      alignment: s.align === "center" ? AlignmentType.CENTER : s.align === "justify" ? AlignmentType.BOTH : AlignmentType.LEFT,
      spacing: { before: twips(before), after: 0, line: twips(s.pitch), lineRule: LineRuleType.EXACT },
      indent: s.align === "center" ? { left: 0 } : indent,
      keepNext,
      keepLines: b.kind !== "text" && b.kind !== "label",
      ...(right ? { tabStops: [{ type: TabStopType.RIGHT, position: twips(spec.dateRight - spec.left) }] } : {}),
      children: [...runs(b.runs, s.size), ...(right ? [new TextRun({ text: "\t", bold: false }), ...runs(right, b.kind === "org" || b.kind === "role" ? setting.body : s.size)] : [])],
    });
  });

  const heading = style("heading");
  const base = { font: FONT, color: template === "standard" ? "111111" : "000000" };
  const list = (kind: "bullet" | "item") => {
    const s = style(kind);
    return {
      reference: kind,
      levels: [{ level: 0, format: LevelFormat.BULLET, text: spec.dot, alignment: AlignmentType.LEFT, style: { run: { font: FONT, size: halves(spec.dotSize), bold: false }, paragraph: { indent: { left: twips(s.x - spec.left), hanging: twips(s.x - s.dot!) } } } }],
    };
  };
  const document = new Document({
    creator: name || "CV",
    lastModifiedBy: name || "CV",
    title: name ? `${name} CV` : "CV",
    styles: {
      default: {
        document: { run: { ...base, size: halves(setting.body) } },
        title: { run: { ...base, size: halves(style("name").size), bold: true } },
        heading1: {
          run: { ...base, size: halves(heading.size), bold: true, color: color(spec.rule.color) },
          paragraph: { keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: Math.round(spec.rule.width * 8), color: color(spec.rule.color), space: RULE_SPACE } } },
        },
        heading2: { run: { ...base, size: halves(style("org").size), bold: true } },
      },
      paragraphStyles: [{ id: "CvRole", name: "Role", basedOn: "Normal", next: "Normal", quickFormat: true, run: { ...base, size: halves(style("role").size) } }],
    },
    numbering: { config: [list("bullet"), list("item")] },
    sections: [
      {
        properties: {
          page: {
            size: { width: twips(A4.width), height: twips(A4.height) },
            // The bottom has a little to spare, because Word and others place letters slightly differently.
            margin: { top: twips(spec.firstBaseline - style("name").pitch + DESCENT * style("name").size), bottom: twips(A4.height - spec.lastBaseline - 10), left: twips(spec.left), right: twips(A4.width - spec.right), header: 0, footer: 0 },
          },
        },
        children: paragraphs,
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(document));
}
