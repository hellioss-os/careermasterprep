import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Canvas, Document, Link, Page, renderToBuffer } from "@react-pdf/renderer";
import { A4, faceOf, type Fit, type Page as CvPage } from "@/lib/cv/page";
import { TEMPLATES } from "@/lib/cv/templates";
import type { CvTemplate } from "@/lib/domain/preparation";

const FILES = { regular: "CvSans-Regular.ttf", bold: "CvSans-Bold.ttf", italic: "CvSans-Italic.ttf", boldItalic: "CvSans-BoldItalic.ttf" };
type Fonts = Record<keyof typeof FILES, Uint8Array>;

/** The built-in PDF fonts have no letters such as ł, ş or ễ, so the app carries its own (SIL Open Font License). */
let fonts: Promise<Fonts> | undefined;
async function loadFonts(): Promise<Fonts> {
  const load = async (file: string) => new Uint8Array(await readFile(path.join(process.cwd(), "src/server/cv/fonts", file)));
  const [regular, bold, italic, boldItalic] = await Promise.all([load(FILES.regular), load(FILES.bold), load(FILES.italic), load(FILES.boldItalic)]);
  return { regular, bold, italic, boldItalic };
}

/** The part of the drawing surface used here. The library types it as `any`. */
type Pen = {
  font: (src: Uint8Array) => Pen;
  fontSize: (n: number) => Pen;
  fillColor: (c: string) => Pen;
  text: (t: string, x: number, y: number, o: { lineBreak: false; baseline: "alphabetic" }) => Pen;
  rect: (x: number, y: number, w: number, h: number) => Pen;
  fill: () => Pen;
};

function draw(pen: Pen, page: CvPage, template: CvTemplate, font: Fonts) {
  const spec = TEMPLATES[template];
  const text = template === "standard" ? "#111111" : "#000000";
  for (const rule of page.rules) pen.rect(rule.x1, rule.y - rule.width / 2, rule.x2 - rule.x1, rule.width).fillColor(spec.rule.color).fill();
  for (const line of page.lines) {
    for (const p of line.pieces) {
      const color = p.link ? spec.linkColor : line.heading && template === "standard" ? spec.rule.color : text;
      pen.font(font[faceOf(p)]).fontSize(p.size).fillColor(color).text(p.text, p.x, line.y, { lineBreak: false, baseline: "alphabetic" });
      if (p.underline) pen.rect(p.x, line.y + 1.1, p.width, p.bold && !p.link ? 1.05 : 0.7).fill();
    }
  }
}

/** Draws the pages exactly as they were laid out, so the preview, the page count and the file always agree. */
export async function renderPdf(fit: Fit, template: CvTemplate, name: string): Promise<Uint8Array> {
  fonts ??= loadFonts();
  const loaded = await fonts.catch((error) => {
    fonts = undefined;
    throw error;
  });
  return new Uint8Array(
    await renderToBuffer(
      <Document title={name ? `${name} CV` : "CV"} author={name || undefined}>
        {fit.pages.map((page, i) => (
          <Page key={i} size="A4">
            {/* Nothing is clipped to this box. At the full height of the page it would be moved to a page of its own. */}
            <Canvas
              style={{ position: "absolute", top: 0, left: 0, width: A4.width / 2, height: A4.height / 2 }}
              paint={(pen: Pen) => {
                draw(pen, page, template, loaded);
                return null;
              }}
            />
            {page.lines.flatMap((line, l) =>
              line.pieces
                .filter((p) => p.link)
                .map((p, k) => <Link key={`${l}-${k}`} src={p.link!} style={{ position: "absolute", left: p.x, top: line.y - p.size * 0.8, width: p.width, height: p.size * 1.1 }} />),
            )}
          </Page>
        ))}
      </Document>,
    ),
  );
}
