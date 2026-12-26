import type { CvContent, CvEntry, CvSection, SectionLayout } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { boldRuns, plainText, type Run } from "./text";
import { isBlankEntry, SKILLS_HEADING, STUDY_HEADING } from "./truth";

export type BlockKind = "name" | "contact" | "summary" | "heading" | "org" | "role" | "bullet" | "item" | "text" | "label";
/** One paragraph of the page. The PDF, the DOCX and the preview are all drawn from these. */
export type Block = { kind: BlockKind; id: string; runs: Run[]; right?: Run[] };

const LIST_HEADING = /\b(?:awards?|hono(?:u)?rs?|achievements?|certifi\w+|competitions?|scholarships?|penghargaan|prestasi|sertifi\w+|beasiswa)\b/i;
const COMPACT_HEADING = /\b(?:projects?|ventures?|start-?ups?|publications?|proyek)\b/i;

export function layoutOf(section: Pick<CvSection, "title" | "layout">, template: CvTemplate): SectionLayout {
  if (section.layout) return section.layout;
  if (template === "standard") return "entries";
  return SKILLS_HEADING.test(section.title) ? "labels" : LIST_HEADING.test(section.title) ? "list" : COMPACT_HEADING.test(section.title) ? "compact" : "entries";
}

/** What will be printed: empty lines, entries and sections left out. */
export function printable(c: CvContent): CvContent {
  const filled = (s: string) => plainText(s).trim() !== "";
  return {
    ...c,
    sections: c.sections
      .map((s) => ({ ...s, entries: s.entries.map((e) => ({ ...e, bullets: e.bullets.filter((b) => filled(b.text)) })).filter((e) => !isBlankEntry(e) || e.bullets.length > 0) }))
      .filter((s) => s.entries.length > 0),
  };
}

const EMAIL = /^[^\s@|]+@[^\s@|]+\.[a-z]{2,}$/i;
const PHONE = /^\+?\d[\d\s().-]{6,}\d$/;
const WEB = /^(?:https?:\/\/)?(?:[a-z\d-]+\.)+[a-z]{2,}(?:\/\S*)?$/i;
/** Only web addresses, so nothing else can hide behind a link. */
export const webLink = (s: string | undefined) => (s && WEB.test(s.trim()) ? (/^https?:/i.test(s.trim()) ? s.trim() : `https://${s.trim()}`) : undefined);

/** `[Portfolio](https://example.com)` prints as a linked word. */
const NAMED_LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;
function contactRuns(line: string, template: CvTemplate): Run[] {
  const parts = plainText(line).split("|").map((p) => p.trim()).filter(Boolean);
  const between = template === "one_page" ? "  |  " : " | ";
  return parts.flatMap((part, i) => {
    const named = NAMED_LINK.exec(part);
    const text = named ? named[1]! : part;
    // Only the web addresses are links on one page, and every way to reach the person on two.
    const link = named ? webLink(named[2]) : EMAIL.test(part) ? (template === "two_page" ? `mailto:${part}` : undefined) : PHONE.test(part) ? (template === "two_page" ? `tel:${part.replace(/[^\d+]/g, "")}` : undefined) : webLink(part);
    const run: Run = link && template !== "standard" ? { text, link, underline: true } : { text };
    return i ? [{ text: between }, run] : [run];
  });
}

const sameOrg = (a: string, b: string) => a.trim() !== "" && a.trim().toLowerCase() === b.trim().toLowerCase();
const joinRuns = (parts: Run[][], between: string): Run[] => parts.filter((p) => p.some((r) => r.text)).flatMap((p, i): Run[] => (i ? [{ text: between }, ...p] : p));
const bold = (text: string): Run[] => (text ? [{ text, bold: true }] : []);
const plain = (text: string): Run[] => (text ? [{ text }] : []);

function entryBlocks(entries: CvEntry[], template: CvTemplate, study: boolean): Block[] {
  const out: Block[] = [];
  const bullets = (e: CvEntry) => e.bullets.forEach((b) => out.push({ kind: "bullet", id: b.id, runs: boldRuns(b.text) }));
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!;
    if (template === "standard") {
      const main = e.heading || e.organization;
      if (main || e.dates || e.place) out.push({ kind: "org", id: e.id, runs: bold(main), right: plain([e.place, e.dates].filter(Boolean).join(", ")) });
      if (e.heading && e.organization) out.push({ kind: "role", id: e.id, runs: plain(e.organization) });
      bullets(e);
      continue;
    }
    const group = [e];
    while (sameOrg(e.organization, entries[i + 1]?.organization ?? "")) group.push(entries[++i]!);
    const place = group.find((g) => g.place)?.place ?? "";
    const one = template === "one_page";
    // One role puts its dates beside the employer on two pages, and beside the role on one.
    const datesOnOrg = !e.heading || !e.organization || (group.length === 1 && (one ? study : true));
    const link = webLink(e.url);
    const linked = (runs: Run[]): Run[] => (link ? runs.map((r) => ({ ...r, link, underline: true })) : runs);
    const main = e.organization || e.heading;
    const comma = study && e.organization ? main.indexOf(",") : -1;
    const dates: Run[] = e.dates ? [{ text: e.dates, ...(one ? {} : { bold: true }) }] : [];
    const top = datesOnOrg ? (one && !study ? joinRuns([plain(place), dates.map((d) => ({ ...d, italic: true }))], "  ") : dates) : one ? plain(place) : [];
    const name = comma > 0 ? [...bold(main.slice(0, comma)), ...plain(main.slice(comma))] : bold(main);
    const showPlace = place && (!one || (study && datesOnOrg)) ? plain(`, ${place}`) : [];
    if (main || top.length) out.push({ kind: "org", id: e.id, runs: [...linked(name), ...showPlace], right: top });
    for (const g of group) {
      if (g.heading && g.organization) {
        const style: Omit<Run, "text"> = one ? (study ? { italic: true } : {}) : { bold: true, italic: true, underline: true };
        out.push({ kind: "role", id: g.id, runs: [{ text: g.heading, ...style }], right: datesOnOrg ? [] : g.dates ? [{ text: g.dates, ...(one ? { italic: true } : { bold: true }) }] : [] });
      }
      bullets(g);
    }
  }
  return out;
}

/** Name and role on one line, as for a project or a venture. */
const compactBlocks = (entries: CvEntry[], template: CvTemplate): Block[] =>
  entries.flatMap((e): Block[] => {
    const link = webLink(e.url);
    const name: Run[] = joinRuns([bold(e.organization), bold(e.heading)], template === "one_page" ? "  ·  " : " · ").map((r) => ({ ...r, bold: true, ...(link && r.text.trim() !== "·" ? { link, underline: true } : {}) }));
    const right = [e.place, e.dates].filter(Boolean).join(", ");
    return [
      ...(name.length || right ? [{ kind: "org" as const, id: e.id, runs: name, right: right ? [{ text: right, bold: template === "two_page" }] : [] }] : []),
      ...e.bullets.map((b) => ({ kind: "bullet" as const, id: b.id, runs: boldRuns(b.text) })),
    ];
  });

/** One bullet for each entry: a bold label with its year, then what it was for. */
const listBlocks = (entries: CvEntry[]): Block[] =>
  entries.flatMap((e) => {
    if (isBlankEntry(e)) return e.bullets.map((b) => ({ kind: "item" as const, id: b.id, runs: labelled(b.text) }));
    const link = webLink(e.url);
    const year = e.dates && !plainText(e.heading).includes(`(${e.dates})`) ? ` (${e.dates})` : "";
    const rest: Run[] = [e.organization, e.place ?? ""].filter(Boolean).map((text) => ({ text, ...(link ? { link, underline: true } : {}) }));
    const label = bold(`${e.heading}${e.heading ? year : ""}`);
    const tail = !e.heading && e.dates ? plain(year) : [];
    // A note in brackets follows a space, and anything else a comma.
    const about = [...rest.map((r) => [r]), ...e.bullets.map((b) => boldRuns(b.text))].flatMap((r, i): Run[] => (i ? [{ text: r[0]?.text.startsWith("(") ? " " : ", " }, ...r] : r));
    return [{ kind: "item" as const, id: e.id, runs: [...label, ...(label.length && about.length ? plain(": ") : []), ...about, ...tail] }];
  });

/** Entries without lines of their own share one line. The others are a bold name over a line of items. */
function lineBlocks(entries: CvEntry[]): Block[] {
  const out: Block[] = [];
  let open: Block | null = null;
  for (const e of entries) {
    const link = webLink(e.url);
    const name = [e.heading, e.organization, e.dates].filter(Boolean).join(", ");
    if (e.bullets.length) {
      open = null;
      if (name) out.push({ kind: "text", id: e.id, runs: bold(name) });
      out.push({ kind: "text", id: e.bullets[0]!.id, runs: joinRuns(e.bullets.map((b) => boldRuns(b.text)), BAR) });
      continue;
    }
    const run: Run = link ? { text: name, bold: true, italic: true, link, underline: true } : { text: name };
    if (open) open.runs.push({ text: BAR }, run);
    else out.push((open = { kind: "text", id: e.id, runs: [run] }));
  }
  return out;
}

/** The first space does not break, so a line never starts with the bar. */
const BAR = "\u00a0| ";
const LABEL = /^([^:,.]{1,40}):\s*(.*)$/s;
const labelled = (text: string): Run[] => {
  const m = text.includes("**") ? null : LABEL.exec(text);
  return m ? [{ text: `${m[1]}:`, bold: true }, ...plain(m[2] ? ` ${m[2]}` : "")] : boldRuns(text);
};

/** Lines that carry the same label are one paragraph, because a line may only cite a few facts. */
function labelBlocks(entries: CvEntry[]): Block[] {
  const out: Block[] = [];
  let last = "";
  for (const e of entries) {
    const only = [e.organization, e.dates && `(${e.dates})`].filter(Boolean).join(" ");
    if (!e.bullets.length || only) out.push({ kind: "label", id: e.id, runs: [...bold(e.heading), ...plain(only ? `${e.heading ? ", " : ""}${only}` : "")] });
    last = "";
    for (const b of e.bullets) {
      const text = !only && e.heading && !LABEL.test(plainText(b.text)) ? `${e.heading}: ${plainText(b.text)}` : b.text;
      const m = text.includes("**") ? null : LABEL.exec(text);
      if (m && m[1] === last) out.at(-1)!.runs.push({ text: `, ${m[2]}` });
      else out.push({ kind: "label", id: b.id, runs: labelled(text) });
      last = m?.[1] ?? "";
    }
  }
  return out;
}

export function blocksOf(content: CvContent, template: CvTemplate): Block[] {
  const cv = printable(content);
  const fancy = template !== "standard";
  const out: Block[] = [];
  if (cv.fullName) out.push({ kind: "name", id: "name", runs: bold(template === "two_page" ? cv.fullName.toUpperCase() : cv.fullName) });
  const contact = contactRuns(cv.contactLine, template);
  if (contact.length) out.push({ kind: "contact", id: "contact", runs: contact });
  if (plainText(cv.summary.text).trim()) out.push({ kind: "summary", id: "summary", runs: boldRuns(cv.summary.text) });
  for (const s of cv.sections) {
    out.push({ kind: "heading", id: s.id, runs: bold(fancy ? s.title.toUpperCase() : s.title) });
    const layout = layoutOf(s, template);
    if (layout === "compact") out.push(...compactBlocks(s.entries, template));
    else if (layout === "list") out.push(...listBlocks(s.entries));
    else if (layout === "line") out.push(...lineBlocks(s.entries));
    else if (layout === "labels") out.push(...labelBlocks(s.entries));
    else out.push(...entryBlocks(s.entries, template, STUDY_HEADING.test(s.title)));
  }
  return out;
}
