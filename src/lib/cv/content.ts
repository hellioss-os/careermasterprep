import type { FactInput } from "@/lib/ai/types";
import type { CvBullet, CvContent, CvEntry } from "@/lib/domain/cv";
import { dateRange, isUnfinished, recency } from "./dates";
import { isBlankEntry, suggestStudyDates } from "./truth";

export const LIMITS = { sections: 10, entries: 20, bullets: 12, bulletText: 500, factsPerLine: 6 } as const;
export const newId = () => crypto.randomUUID().slice(0, 13);

/** Removes characters that Word, PDF and the database cannot hold, and puts each line on one line. */
export const cleanLine = (s: string) =>
  s
    .replace(/\p{Cs}/gu, "")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\u200B\u2060\uFEFF\uFFFE\uFFFF]/gu, "")
    .normalize("NFC")
    .trim();

export function cleanContent(content: CvContent): CvContent {
  return {
    fullName: cleanLine(content.fullName),
    contactLine: cleanLine(content.contactLine),
    summary: { ...content.summary, text: cleanLine(content.summary.text) },
    sections: content.sections.map((s) => ({
      ...s,
      title: cleanLine(s.title) || "Untitled section",
      entries: s.entries.map((e) => ({
        ...e,
        heading: cleanLine(e.heading),
        organization: cleanLine(e.organization),
        dates: cleanLine(e.dates),
        bullets: e.bullets.map((b) => ({ ...b, text: cleanLine(b.text) })),
      })),
    })),
  };
}

export const blankContent = (fullName: string, contactLine: string): CvContent => ({
  fullName,
  contactLine,
  summary: { text: "", factIds: [] },
  sections: ["Education", "Experience", "Skills"].map((title) => ({ id: newId(), title, entries: [] })),
});

/** Every id in the content, so a duplicate can be refused: truth issues point at lines by id. */
export const contentIds = (c: CvContent) => ["summary", ...c.sections.flatMap((s) => [s.id, ...s.entries.flatMap((e) => [e.id, ...e.bullets.map((b) => b.id)])])];
export const contentFactIds = (c: CvContent) => [
  ...new Set([...c.summary.factIds, ...c.sections.flatMap((s) => s.entries.flatMap((e) => [...e.factIds, ...e.bullets.flatMap((b) => b.factIds)]))]),
];

/** Drops links to facts for which `keep` is false. */
export function filterFactLinks(c: CvContent, keep: (id: string) => boolean): CvContent {
  return {
    ...c,
    summary: { ...c.summary, factIds: c.summary.factIds.filter(keep) },
    sections: c.sections.map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({ ...e, factIds: e.factIds.filter(keep), bullets: e.bullets.map((b) => ({ ...b, factIds: b.factIds.filter(keep) })) })),
    })),
  };
}

/** What will be printed: empty lines, entries and sections left out. */
export function printable(c: CvContent): CvContent {
  return {
    ...c,
    sections: c.sections
      .map((s) => ({
        ...s,
        entries: s.entries.map((e) => ({ ...e, bullets: e.bullets.filter((b) => b.text.trim()) })).filter((e) => !isBlankEntry(e) || e.bullets.length > 0),
      }))
      .filter((s) => s.entries.length > 0),
  };
}

/** Every piece of text the exported file must contain, in order. */
export function printedLines(c: CvContent): string[] {
  const p = printable(c);
  return [
    p.fullName,
    p.contactLine,
    p.summary.text,
    ...p.sections.flatMap((s) => [s.title, ...s.entries.flatMap((e) => [e.heading, e.dates, e.organization, ...e.bullets.map((b) => b.text)])]),
  ].filter((l) => l.trim());
}

function toBullets(detail: string): string[] {
  const lines = detail.split(/\n+/).map((l) => cleanLine(l.replace(/^\s*(?:[•●▪◦‣*–—-]|o(?=\s))\s+/u, "")));
  return lines
    .filter(Boolean)
    .flatMap((l) => (l.length <= LIMITS.bulletText ? [l] : l.split(/(?<=[.;])\s+/)))
    .flatMap((l) => (l.length <= LIMITS.bulletText ? [l] : (l.match(/.{1,480}(?:\s|$)/g) ?? [l.slice(0, 500)]).map((x) => x.trim())))
    .slice(0, LIMITS.bullets);
}

/** One CV entry made only of what the fact says. */
export function entryFromFact(fact: FactInput, today: string): CvEntry {
  const study = (fact.kind === "education" || fact.kind === "certification") && isUnfinished(fact.endDate, today);
  return {
    id: newId(),
    heading: cleanLine(fact.title).slice(0, 200),
    organization: cleanLine(fact.organization).slice(0, 200),
    dates: cleanLine(study ? suggestStudyDates(fact) : dateRange(fact.startDate, fact.endDate)).slice(0, 80),
    factIds: [fact.id],
    bullets: toBullets(fact.detail).map((text) => ({ id: newId(), text, factIds: [fact.id] })),
  };
}

function skillBullets(facts: FactInput[]): CvBullet[] {
  const bullets: CvBullet[] = [];
  for (const f of facts) {
    const title = cleanLine(f.title);
    const last = bullets.at(-1);
    if (last && last.factIds.length < LIMITS.factsPerLine && last.text.length + title.length + 2 <= LIMITS.bulletText) {
      last.text += `, ${title}`;
      last.factIds.push(f.id);
    } else if (bullets.length < LIMITS.bullets) bullets.push({ id: newId(), text: title, factIds: [f.id] });
  }
  return bullets;
}

const ORDER = [
  ["education", "Education"],
  ["experience", "Experience"],
  ["leadership", "Leadership"],
  ["project", "Projects"],
  ["award", "Awards"],
  ["certification", "Certifications"],
] as const;

/** A first draft from confirmed facts: nothing added, most recent first. */
export function contentFromFacts(person: { fullName: string; contactLine: string }, facts: FactInput[], today: string): CvContent {
  const sections = ORDER.map(([kind, title]) => ({
    id: newId(),
    title,
    entries: facts
      .filter((f) => f.kind === kind)
      .sort((a, b) => recency(b.startDate, b.endDate) - recency(a.startDate, a.endDate))
      .slice(0, LIMITS.entries)
      .map((f) => entryFromFact(f, today)),
  })).filter((s) => s.entries.length > 0) as CvContent["sections"];
  const skills = skillBullets(facts.filter((f) => f.kind === "skill"));
  if (skills.length) sections.push({ id: newId(), title: "Skills", entries: [{ id: newId(), heading: "", organization: "", dates: "", factIds: [], bullets: skills }] });
  return { ...person, summary: { text: "", factIds: [] }, sections };
}

/** A copy whose lines have their own ids. */
export function copyContent(c: CvContent): CvContent {
  return { ...c, sections: c.sections.map((s) => ({ ...s, id: newId(), entries: s.entries.map((e) => ({ ...e, id: newId(), bullets: e.bullets.map((b) => ({ ...b, id: newId() })) })) })) };
}
