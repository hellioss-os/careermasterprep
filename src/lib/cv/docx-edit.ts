import { hasEntry, openZip, readEntry, replaceEntry } from "./zip";

/**
 * Changes the text of chosen paragraphs of a DOCX and leaves everything else as it was, byte for byte.
 * It scans the XML instead of parsing and rewriting it, and refuses what it cannot edit safely.
 */
export class DocxEditError extends Error {}

const MAIN = "word/document.xml";
const NAMESPACES = ["http://schemas.openxmlformats.org/wordprocessingml/2006/main", "http://purl.oclc.org/ooxml/wordprocessingml/main"];

export type DocxParagraph = {
  /** Position among all paragraphs of the document body. */
  index: number;
  text: string;
  inTable: boolean;
  /** The words are formatted in more than one way. A changed part takes the look of its first words. */
  mixedFormatting: boolean;
  /** Text of the links, which must stay as it is. */
  links: string[];
  /** Why this paragraph cannot be edited here, or null. */
  locked: string | null;
};

type Node = { name: string; start: number; end: number; innerStart: number; innerEnd: number; children: Node[] };

/** Reads tags into a tree of offsets. Throws on anything not well formed, so no offset is ever a guess. */
function scan(xml: string): Node {
  const root: Node = { name: "", start: 0, end: xml.length, innerStart: 0, innerEnd: xml.length, children: [] };
  const stack = [root];
  let at = 0;
  const bad = () => new DocxEditError("This document's text could not be read safely, so it cannot be edited here.");
  while (true) {
    const open = xml.indexOf("<", at);
    if (open < 0) break;
    const skip = (from: string, to: string) => {
      if (!xml.startsWith(from, open)) return false;
      const close = xml.indexOf(to, open + from.length);
      if (close < 0) throw bad();
      at = close + to.length;
      return true;
    };
    if (skip("<!--", "-->") || skip("<?", "?>")) continue;
    // CDATA and DOCTYPE do not occur in files Word writes.
    if (xml[open + 1] === "!") throw bad();
    let close = open + 1;
    for (let quote = ""; close < xml.length; close++) {
      const ch = xml[close]!;
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
    }
    if (close >= xml.length) throw bad();
    at = close + 1;
    const closing = xml[open + 1] === "/";
    const name = /^[\w:.-]+/.exec(xml.slice(open + (closing ? 2 : 1), Math.min(close, open + 200)))?.[0];
    if (!name) throw bad();
    if (closing) {
      const node = stack.pop()!;
      if (node === root || node.name !== name) throw bad();
      node.innerEnd = open;
      node.end = at;
    } else {
      const node: Node = { name, start: open, end: at, innerStart: at, innerEnd: at, children: [] };
      stack.at(-1)!.children.push(node);
      if (xml[close - 1] !== "/") stack.push(node);
      if (stack.length > 200) throw bad();
    }
  }
  if (stack.length !== 1) throw bad();
  return root;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => (name ? (ENTITIES[name] ?? all) : String.fromCodePoint(parseInt(hex ?? dec!, hex ? 16 : 10))));
const encode = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** `known` is false when the run also holds something that is not text. */
type Piece = { text: string; format: string; rPr: string; known: boolean };
/** What a paragraph is made of: stretches of plain runs, and links that are kept as they are. */
type Segment = { kind: "runs"; pieces: Piece[]; start: number; end: number; marks: string } | { kind: "link"; text: string; start: number; end: number };
type Parsed = DocxParagraph & { node: Node; prefix: string; segments: Segment[] };

const LOCKS: [RegExp, string][] = [
  [/^(?:fldChar|fldSimple|instrText|fldData)$/, "It contains a field, such as a page number or a date that Word fills in."],
  [/^(?:ins|del|moveFrom|moveTo|delText|rPrChange|pPrChange|moveFromRangeStart|moveToRangeStart)$/, "It has tracked changes. Accept or reject them in Word first."],
  [/^(?:comment\w*)$/, "It has a comment attached."],
  [/^(?:drawing|pict|object|AlternateContent|txbxContent)$/, "It contains a picture, shape or text box."],
  [/^(?:footnoteReference|endnoteReference)$/, "It has a footnote."],
  [/^(?:sdt)$/, "It contains a form field."],
  [/^(?:oMath|oMathPara)$/, "It contains an equation."],
];

function parse(xml: string): Parsed[] {
  const prefix = NAMESPACES.map((ns) => new RegExp(`xmlns:([\\w.-]+)=["']${ns.replace(/[.]/g, "\\.")}["']`).exec(xml)?.[1]).find(Boolean);
  if (!prefix) throw new DocxEditError("This document's text could not be read safely, so it cannot be edited here.");
  const local = (n: Node) => n.name.slice(n.name.indexOf(":") + 1);
  const isW = (n: Node, name: string) => n.name === `${prefix}:${name}`;
  const raw = (n: Node) => xml.slice(n.start, n.end);
  const attribute = (n: Node, name: string) => new RegExp(`\\s${prefix}:${name}=["']([^"']*)["']`).exec(xml.slice(n.start, n.innerStart))?.[1];

  const paragraphs: Parsed[] = [];
  /** Fields and moved text can run over several paragraphs, so their state is carried along. */
  let fieldDepth = 0;
  let moving = 0;

  const lockOf = (n: Node): string | null => {
    const name = local(n);
    const lock = LOCKS.find(([re]) => re.test(name));
    if (lock) return lock[1];
    for (const c of n.children) {
      const inner = lockOf(c);
      if (inner) return inner;
    }
    return null;
  };
  const track = (n: Node) => {
    if (isW(n, "fldChar")) {
      const type = attribute(n, "fldCharType");
      if (type === "begin") fieldDepth++;
      if (type === "end") fieldDepth = Math.max(0, fieldDepth - 1);
    }
    if (isW(n, "moveFromRangeStart") || isW(n, "moveToRangeStart")) moving++;
    if (isW(n, "moveFromRangeEnd") || isW(n, "moveToRangeEnd")) moving = Math.max(0, moving - 1);
  };

  const unknown = "It contains something this editor does not know how to keep.";
  const readRun = (run: Node): Piece => {
    let known = true;
    let text = "";
    let rPr = "";
    for (const c of run.children) {
      const name = isW(c, local(c)) ? local(c) : "?";
      if (name === "rPr") rPr = raw(c);
      else if (name === "t") {
        const value = decode(xml.slice(c.innerStart, c.innerEnd));
        text += /\sxml:space=["']preserve["']/.test(xml.slice(c.start, c.innerStart)) ? value : value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
      } else if (name === "tab") text += "\t";
      else if (name === "cr" || (name === "br" && (attribute(c, "type") ?? "textWrapping") === "textWrapping")) text += "\n";
      else if (name === "noBreakHyphen") text += "\u2011";
      else if (name !== "lastRenderedPageBreak" && name !== "softHyphen") known = false;
    }
    // Language and spelling marks do not change how words look.
    const format = rPr.replace(new RegExp(`<${prefix}:(?:lang|noProof)\\b[^>]*/>`, "g"), "").replace(new RegExp(`^<${prefix}:rPr\\s*/>$|^<${prefix}:rPr></${prefix}:rPr>$`), "");
    return { text, format, rPr, known };
  };

  const read = (p: Node, inTable: boolean, outerLock: string | null): Parsed => {
    const startedInside = fieldDepth > 0 ? LOCKS[0]![1] : moving > 0 ? LOCKS[1]![1] : null;
    let locked = outerLock ?? startedInside ?? p.children.map(lockOf).find(Boolean) ?? null;
    const segments: Segment[] = [];
    const runs = () => {
      const last = segments.at(-1);
      if (last?.kind === "runs") return last;
      const fresh: Segment = { kind: "runs", pieces: [], start: -1, end: -1, marks: "" };
      segments.push(fresh);
      return fresh;
    };
    let shown = "";
    for (const c of p.children) {
      if (isW(c, "pPr")) continue;
      if (isW(c, "r")) {
        const piece = readRun(c);
        if (!piece.known) locked ??= unknown;
        const s = runs();
        s.pieces.push(piece);
        if (s.start < 0) s.start = c.start;
        s.end = c.end;
        shown += piece.text;
      } else if (isW(c, "hyperlink")) {
        const inner = c.children.map((r) => (isW(r, "r") ? readRun(r) : isW(r, "proofErr") || isW(r, "bookmarkStart") || isW(r, "bookmarkEnd") ? { text: "", known: true } : { text: "", known: false }));
        const text = inner.map((i) => i.text).join("");
        if (inner.some((i) => !i.known) || !text) locked ??= unknown;
        segments.push({ kind: "link", text, start: c.start, end: c.end });
        shown += text;
      } else if (isW(c, "proofErr") || isW(c, "bookmarkStart") || isW(c, "bookmarkEnd")) {
        const s = runs();
        if (s.start < 0) s.start = c.start;
        s.end = c.end;
        if (!isW(c, "proofErr")) s.marks += raw(c);
      } else locked ??= unknown;
    }
    const formats = new Set(segments.flatMap((s) => (s.kind === "runs" ? s.pieces.filter((x) => x.text.trim()).map((x) => x.format) : [])));
    return {
      index: paragraphs.length,
      text: shown,
      inTable,
      mixedFormatting: formats.size > 1,
      links: segments.flatMap((s) => (s.kind === "link" ? [s.text] : [])),
      locked,
      node: p,
      prefix,
      segments,
    };
  };

  const walk = (n: Node, inTable: boolean, lock: string | null) => {
    for (const c of n.children) {
      if (isW(c, "p")) {
        paragraphs.push(read(c, inTable, lock));
        // Text boxes hold paragraphs of their own. They are listed so positions stay true, but locked.
        const visit = (x: Node) => {
          track(x);
          for (const y of x.children) {
            if (isW(y, "p")) paragraphs.push(read(y, false, LOCKS[3]![1]));
            visit(y);
          }
        };
        visit(c);
        continue;
      }
      track(c);
      const name = local(c);
      let inner = lock;
      if (/^(?:ins|del|moveFrom|moveTo)$/.test(name)) inner ??= LOCKS[1]![1];
      if (name === "AlternateContent" || name === "txbxContent") inner ??= LOCKS[3]![1];
      if (isW(c, "sdt")) {
        const properties = c.children.find((x) => isW(x, "sdtPr"));
        // Word overwrites or discards text in these.
        if (properties?.children.some((x) => /^(?:dataBinding|showingPlcHdr|dropDownList|comboBox|date|checkbox|docPartObj)$/.test(local(x)))) inner ??= LOCKS[5]![1];
      }
      walk(c, inTable || isW(c, "tbl"), inner);
    }
  };
  walk(scan(xml), false, null);
  return paragraphs;
}

function readXml(zip: ReturnType<typeof openZip>): string {
  if (zip.entries.some((e) => e.name.startsWith("_xmlsignatures/"))) throw new DocxEditError("This document is digitally signed. Changing it would break the signature.");
  if (!hasEntry(zip, MAIN)) throw new DocxEditError("This document has no text to edit.");
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readEntry(zip, MAIN));
  } catch (error) {
    if (error instanceof TypeError) throw new DocxEditError("This document's text could not be read safely, so it cannot be edited here.");
    throw error;
  }
}

const publicView = ({ index, text, inTable, mixedFormatting, links, locked }: Parsed): DocxParagraph => ({ index, text, inTable, mixedFormatting, links, locked });

/** Paragraphs that have text, in reading order. */
export function listParagraphs(docx: Uint8Array): DocxParagraph[] {
  return parse(readXml(openZip(docx)))
    .filter((p) => p.text.trim() !== "")
    .map(publicView);
}

/** A tab, a line break and text, as the elements Word uses for them. */
function runXml(prefix: string, rPr: string, text: string): string {
  if (!text) return "";
  const body = text
    .split(/([\t\n\u2011])/)
    .filter(Boolean)
    .map((part) =>
      part === "\t" ? `<${prefix}:tab/>` : part === "\n" ? `<${prefix}:br/>` : part === "\u2011" ? `<${prefix}:noBreakHyphen/>` : `<${prefix}:t xml:space="preserve">${encode(part)}</${prefix}:t>`,
    )
    .join("");
  return `<${prefix}:r>${rPr}${body}</${prefix}:r>`;
}

const cleanText = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[^\t\n\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "");

function rewrite(xml: string, p: Parsed, next: string): string {
  const links = p.segments.filter((s) => s.kind === "link");
  // Cut the new text at the links, which stay in place with their targets.
  const parts: string[] = [];
  let rest = next;
  links.forEach((link, i) => {
    const before = p.segments.slice(0, p.segments.indexOf(link)).map((s) => (s.kind === "runs" ? s.pieces.map((x) => x.text).join("") : s.text)).join("");
    // Prefer the link where it already was, so the same words earlier in the line are not mistaken for it.
    const done = next.length - rest.length;
    const at = next.startsWith(before + link.text) && before.length >= done ? before.length - done : i === links.length - 1 && next.endsWith(p.text.slice(before.length)) ? next.length - (p.text.length - before.length) - done : rest.indexOf(link.text);
    if (at < 0) throw new DocxEditError(`The linked words “${link.text}” must stay as they are. Change them in Word instead.`);
    parts.push(rest.slice(0, at));
    rest = rest.slice(at + link.text.length);
  });
  parts.push(rest);

  const firstPlain = p.segments.flatMap((s) => (s.kind === "runs" ? s.pieces.filter((x) => x.text !== "") : []))[0];
  let out = "";
  let i = 0;
  let segment: Extract<Segment, { kind: "runs" }> | null = null;
  const flush = () => {
    const text = parts[i++]!;
    const old = segment?.pieces.map((x) => x.text).join("") ?? "";
    if (segment && text === old) out += xml.slice(segment.start, segment.end);
    else {
      const rPr = segment?.pieces.find((x) => x.text !== "")?.rPr ?? firstPlain?.rPr ?? "";
      out += (segment?.marks ?? "") + runXml(p.prefix, rPr, text);
    }
    segment = null;
  };
  for (const s of p.segments) {
    if (s.kind === "runs") segment = s;
    else {
      flush();
      out += xml.slice(s.start, s.end);
    }
  }
  flush();
  const properties = p.node.children.find((c) => c.name === `${p.prefix}:pPr`);
  return xml.slice(p.node.start, properties?.end ?? p.node.innerStart) + out + xml.slice(p.node.innerEnd, p.node.end);
}

export type ParagraphEdit = { index: number; text: string };

/** Returns a new DOCX. The input is not changed. */
export function editParagraphs(docx: Uint8Array, edits: ParagraphEdit[]): { bytes: Uint8Array; changed: number } {
  const zip = openZip(docx);
  const xml = readXml(zip);
  const paragraphs = parse(xml);
  const wanted = new Map(edits.map((e) => [e.index, cleanText(e.text)]));
  if (wanted.size !== edits.length) throw new DocxEditError("The same paragraph was changed twice.");
  const changes = [...wanted]
    .map(([index, text]) => {
      const p = paragraphs[index];
      if (!p || !p.text.trim()) throw new DocxEditError("A changed paragraph is not in this document. Reload the page and try again.");
      return { p, text };
    })
    .filter(({ p, text }) => text !== p.text)
    .sort((a, b) => b.p.node.start - a.p.node.start);
  for (const { p } of changes) if (p.locked) throw new DocxEditError(`“${p.text.slice(0, 60)}” cannot be edited here. ${p.locked}`);
  if (changes.length === 0) throw new DocxEditError("No text was changed.");

  let result = xml;
  for (const { p, text } of changes) result = result.slice(0, p.node.start) + rewrite(xml, p, text) + result.slice(p.node.end);

  // Read the result back: every paragraph must say what was asked for, and nothing else may have moved.
  const after = parse(result);
  const expected = new Map(changes.map(({ p, text }) => [p.index, text]));
  if (after.length !== paragraphs.length || after.some((p, i) => p.text !== (expected.get(i) ?? paragraphs[i]!.text))) {
    throw new DocxEditError("The change could not be made safely, so nothing was saved.");
  }
  return { bytes: replaceEntry(zip, MAIN, new TextEncoder().encode(result)), changed: changes.length };
}
