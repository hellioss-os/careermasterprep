import type { CvContent } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { blocksOf, type Block } from "./blocks";
import { TEMPLATES, type TemplateSpec } from "./templates";
import { runText, type Run } from "./text";
import widths from "./font-widths.json";

export const A4 = { width: 595.28, height: 841.89 };

type Face = "regular" | "bold" | "italic" | "boldItalic";
export const faceOf = (r: Pick<Run, "bold" | "italic">): Face => (r.bold ? (r.italic ? "boldItalic" : "bold") : r.italic ? "italic" : "regular");
const INDEX = new Map(widths.ranges.flatMap(([a, b]) => Array.from({ length: b! - a! + 1 }, (_, i) => a! + i)).map((code, i) => [code, i]));
/** Characters the PDF font has no shape for. They would print as empty boxes. */
export const unprintable = (text: string) => [...new Set(text)].filter((c) => !INDEX.has(c.codePointAt(0)!) && c !== "\n" && c !== "\t");

/** Width in points, from the same font files the PDF carries. */
export function textWidth(text: string, face: Face, size: number): number {
  let units = 0;
  for (const c of text) units += widths[face][INDEX.get(c.codePointAt(0)!) ?? 0]!;
  return (units * size) / widths.unitsPerEm;
}

export type Piece = Run & { x: number; width: number; size: number };
export type PageLine = { id: string; y: number; pieces: Piece[]; heading?: true };
export type Rule = { y: number; x1: number; x2: number; width: number };
export type Page = { lines: PageLine[]; rules: Rule[] };

/** A paragraph as one string, with the style of each character and the running width. */
type Flow = { chars: string[]; run: Run[]; upTo: number[]; size: number };
function flowOf(runs: Run[], size: number): Flow {
  const flow: Flow = { chars: [], run: [], upTo: [0], size };
  for (const r of runs) {
    for (const c of r.text) {
      flow.chars.push(c);
      flow.run.push(r);
      flow.upTo.push(flow.upTo.at(-1)! + textWidth(c, faceOf(r), size));
    }
  }
  return flow;
}
const across = (f: Flow, from: number, to: number) => f.upTo[to]! - f.upTo[from]!;

const WORDY = /[\p{L}\p{M}\d]/u;
/** True when a line may end before character `i`: after a space, or inside a word after a hyphen or dash, as in Word. */
const mayBreak = (f: Flow, i: number) =>
  (f.chars[i - 1] === " " && f.chars[i] !== " ") || (/[-–—]/.test(f.chars[i - 1]!) && WORDY.test(f.chars[i]!) && i > 1 && f.chars[i - 2] !== " ");

type Span = { from: number; to: number };
/** Word narrows the spaces of a justified line a little when that keeps one more word on it. */
const SQUEEZE = 0.25;

/** Fills each line as far as it goes. A word longer than the line is cut. */
function breakLines(f: Flow, room: (line: number) => number, justify: boolean): Span[] {
  const lines: Span[] = [];
  const n = f.chars.length;
  let from = 0;
  while (from < n) {
    const limit = room(lines.length) + 0.01;
    let fits = from;
    let end = from;
    for (let i = from + 1; i <= n; i++) {
      let ink = i;
      while (ink > from && f.chars[ink - 1] === " ") ink--;
      const squeeze = justify ? SQUEEZE * spacesIn(f, from, ink) * textWidth(" ", "regular", f.size) : 0;
      if (across(f, from, ink) - squeeze > limit) break;
      end = i;
      if (i === n || mayBreak(f, i)) fits = i;
    }
    const to = fits > from ? fits : Math.max(end, from + 1);
    lines.push({ from, to });
    from = to;
  }
  return lines;
}

const spacesIn = (f: Flow, from: number, to: number) => {
  let n = 0;
  for (let i = from; i < to; i++) if (f.chars[i] === " ") n++;
  return n;
};
const inkEnd = (f: Flow, { from, to }: Span) => {
  while (to > from && f.chars[to - 1] === " ") to--;
  return to;
};

/** Places a line. Extra room goes to the spaces, which stay in the text so that it reads back as words. */
function place(f: Flow, span: Span, x: number, extra: number): Piece[] {
  const end = inkEnd(f, span);
  const pieces: Piece[] = [];
  let at = x;
  for (let i = span.from; i < end; i++) {
    const width = across(f, i, i + 1) + (f.chars[i] === " " ? extra : 0);
    const last = pieces.at(-1);
    if (last && f.run[i] === f.run[i - 1] && !(extra !== 0 && f.chars[i - 1] === " ")) {
      last.text += f.chars[i];
      last.width += width;
    } else pieces.push({ ...f.run[i]!, text: f.chars[i]!, x: at, width, size: f.size });
    at += width;
  }
  return pieces;
}

export type Setting = {
  /** 0 is the reference's widest spacing and 1 its tightest. */
  tight: number;
  body: number;
};

const mix = (range: readonly [number, number], tight: number) => range[0] + (range[1] - range[0]) * tight;

/** Style and distances of a block once the setting is chosen. The DOCX uses the same numbers. */
export function measure(spec: TemplateSpec, setting: Setting) {
  const scale = setting.body / spec.body[0]!;
  const style = (kind: Block["kind"]) => {
    const s = spec.blocks[kind];
    const isBody = s.size === spec.body[0];
    return isBody ? { ...s, size: setting.body, pitch: s.pitch * scale } : s;
  };
  const gap = (previous: Block["kind"] | null, kind: Block["kind"]) => {
    const range = spec.gaps[`${previous}>${kind}`] ?? (previous === "heading" ? spec.gaps["heading>*"] : undefined) ?? spec.gaps[`>${kind}`] ?? spec.gaps["*"]!;
    return mix(range, setting.tight) * (style(kind).size === setting.body ? scale : 1);
  };
  return { style, gap };
}

/** Everything on every page, in points from the top left, ready to draw. */
export function layoutBlocks(blocks: Block[], spec: TemplateSpec, setting: Setting): Page[] {
  const { style, gap } = measure(spec, setting);
  const pages: Page[] = [{ lines: [], rules: [] }];
  let y = 0;
  let previous: Block["kind"] | null = null;

  const drawn = blocks.map((b) => {
    const s = style(b.kind);
    const rightSize = b.kind === "org" || b.kind === "role" ? setting.body : s.size;
    const rightRuns = (b.right ?? []).map((r) => ({ ...r, width: textWidth(r.text, faceOf(r), rightSize) }));
    const rightWidth = rightRuns.reduce((n, r) => n + r.width, 0);
    const full = spec.right - s.x;
    // A long name wraps before it reaches its dates.
    const beside = rightWidth ? Math.max(full * 0.4, spec.dateRight - rightWidth - 12 - s.x) : full;
    const flow = flowOf(b.runs, s.size);
    const lines = breakLines(flow, (i) => (i === 0 ? beside : full), s.align === "justify");
    return { b, s, rightSize, rightRuns, rightWidth, full, flow, lines, height: (Math.max(1, lines.length) - 1) * s.pitch };
  });

  drawn.forEach((d, i) => {
    const { b, s, full, flow, lines } = d;
    // Headings and names stay with the first line below them.
    let need = d.height;
    for (let j = i, kind = b.kind; (kind === "heading" || kind === "org" || kind === "role") && drawn[j + 1]; j++) {
      const next = drawn[j + 1]!;
      if (kind !== "heading" && next.b.kind !== "bullet" && next.b.kind !== "role") break;
      need += gap(kind, next.b.kind) + next.height;
      kind = next.b.kind;
    }
    const first = previous === null;
    let base = first ? spec.firstBaseline : y + gap(previous, b.kind);
    if (!first && base + need > spec.lastBaseline && pages.at(-1)!.lines.length > 0) {
      pages.push({ lines: [], rules: [] });
      base = spec.nextBaseline;
    }
    const start = pages.at(-1)!;
    if (s.dot !== undefined) start.lines.push({ id: b.id, y: base, pieces: [{ text: spec.dot, x: s.dot, width: textWidth(spec.dot, "regular", spec.dotSize), size: spec.dotSize }] });
    const top = base;
    let at = spec.dateRight - d.rightWidth;
    const right = d.rightRuns.map(({ width, ...run }): Piece => {
      at += width;
      return { ...run, x: at - width, width, size: d.rightSize };
    });
    lines.forEach((span, n) => {
      // Only a paragraph taller than a page gets here with no room left.
      if (base > spec.lastBaseline && n > 0) {
        pages.push({ lines: [], rules: [] });
        base = spec.nextBaseline;
      }
      const natural = across(flow, span.from, inkEnd(flow, span));
      const spaces = spacesIn(flow, span.from, inkEnd(flow, span));
      const extra = s.align === "justify" && spaces > 0 && (n < lines.length - 1 || natural > full) ? (full - natural) / spaces : 0;
      const pieces = place(flow, span, s.align === "center" ? (spec.left + spec.right - natural) / 2 : s.x, extra);
      const line: PageLine = { id: b.id, y: base, pieces, ...(b.kind === "heading" ? { heading: true } : {}) };
      if (lines.length === 1) line.pieces.push(...right);
      const page = pages.at(-1)!;
      const before = page.lines.at(-1);
      if (n === 0 && s.dot !== undefined && before?.id === b.id) before.pieces.push(...line.pieces);
      else page.lines.push(line);
      if (n < lines.length - 1) base += s.pitch;
    });
    // After a name that takes two lines, so that the file reads "name, date" and not the date in the middle of the name.
    if (lines.length !== 1 && right.length) start.lines.push({ id: b.id, y: top, pieces: right });
    if (b.kind === "heading") pages.at(-1)!.rules.push({ y: base + spec.rule.below, x1: spec.left, x2: spec.right, width: spec.rule.width });
    y = base;
    previous = b.kind;
  });
  return pages;
}

export type Fit = {
  pages: Page[];
  setting: Setting;
  /** Pages the template allows, or null when any number is fine. */
  allowed: number | null;
  over: boolean;
};

/** The roomiest setting that fits: first less space between the lines, then smaller text down to the floor. */
export function fitBlocks(blocks: Block[], template: CvTemplate): Fit {
  const spec = TEMPLATES[template];
  const [full, ...smaller] = spec.body;
  const settings: Setting[] = [...Array.from({ length: 11 }, (_, i) => i / 10).map((tight) => ({ tight, body: full! })), ...smaller.map((body) => ({ tight: 1, body }))];
  let last: Fit | null = null;
  for (const setting of settings) {
    const pages = layoutBlocks(blocks, spec, setting);
    last = { pages, setting, allowed: spec.pages, over: spec.pages !== null && pages.length > spec.pages };
    if (!last.over) return last;
  }
  return last!;
}
export const fitCv = (content: CvContent, template: CvTemplate) => fitBlocks(blocksOf(content, template), template);

/** Every piece of text the finished file must contain, in reading order. */
export const printedLines = (content: CvContent, template: CvTemplate = "standard"): string[] =>
  blocksOf(content, template)
    .flatMap((b) => [runText(b.runs), runText(b.right ?? [])])
    .filter((t) => t.trim());
