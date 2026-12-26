import type { FactInput } from "@/lib/ai/types";
import type { CvContent, CvEntry, CvSection } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { cleanLine, contentFromFacts, LIMITS, newId } from "./content";
import { recency } from "./dates";
import { numbersIn } from "./numbers";
import { proposeCuts, scorerFor, without, type LeftOut, type Scorer } from "./relevance";
import { plainText } from "./text";
import { checkTruth, type TruthJob } from "./truth";

export type TailorFact = FactInput & { sourceQuote?: string };
export type TailorInput = {
  person: { fullName: string; contactLine: string };
  facts: TailorFact[];
  job: TruthJob;
  template: CvTemplate;
  /** YYYY-MM-DD */
  today: string;
  /** The person's own latest CV, for what facts do not hold: contact details, places, links and a summary. */
  previous?: CvContent | null;
};

type Kind = Exclude<FactInput["kind"], "skill">;
const ORDER: Record<CvTemplate, Kind[]> = {
  standard: ["education", "experience", "leadership", "project", "award", "certification"],
  one_page: ["experience", "leadership", "project", "education", "award", "certification"],
  two_page: ["education", "experience", "leadership", "award", "project", "certification"],
};
const TITLES: Record<Kind, string> = {
  education: "Education",
  experience: "Professional experience",
  leadership: "Organizational experience",
  project: "Projects",
  award: "Honors and awards",
  certification: "Certifications",
};

/** Bold for what the job asks for and for results. The words stay as they are. */
export function emphasise(text: string, scorer: Scorer): string {
  if (text.includes("**")) return text;
  const spots: [number, number][] = [];
  const add = (part: string) => {
    // Whole words only: the 3 of "3 stores" is not the 3 of "2023".
    const at = part ? text.search(new RegExp(`(?<![\\p{L}\\d]|\\d[.,])${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d]|[.,]\\d)`, "u")) : -1;
    if (at < 0) return;
    // "budget-forecast" is one word to a reader, so all of it is bold or none.
    const from = at - (/[\p{L}\d]+-$/u.exec(text.slice(0, at))?.[0].length ?? 0);
    const to = at + part.length + (/^(?:-[\p{L}\d]+)+/u.exec(text.slice(at + part.length))?.[0].length ?? 0);
    if (!spots.some(([a, b]) => from < b && to > a)) spots.push([from, to]);
  };
  numbersIn(text)
    // "two", "3 teams" and "2025" are not results worth bold.
    .filter((n) => /\d/.test(n.text) && n.unit !== "period" && (n.unit !== "plain" || n.more || (n.value >= 10 && !/^(?:19|20)\d\d$/.test(n.text))))
    .slice(0, 3)
    .forEach((n) => add(n.text));
  scorer.matches(text).slice(0, 3).forEach(add);
  return spots.sort((a, b) => b[0] - a[0]).reduce((s, [a, b]) => `${s.slice(0, a)}**${s.slice(a, b)}**${s.slice(b)}`, text);
}

/** Entries by date, with several roles at one organisation kept together. */
function byDate(entries: CvEntry[]): CvEntry[] {
  const at = (e: CvEntry) => recency("", e.dates);
  const org = (e: CvEntry) => e.organization.trim().toLowerCase() || e.id;
  const newest = new Map<string, number>();
  for (const e of entries) newest.set(org(e), Math.max(newest.get(org(e)) ?? 0, at(e)));
  return [...entries].sort((a, b) => newest.get(org(b))! - newest.get(org(a))! || (org(a) === org(b) ? 0 : org(a) < org(b) ? -1 : 1) || at(b) - at(a));
}

const LABEL = /^\s*(?:[•●▪·*-]\s*)*([\p{L}][\p{L}\s&/]{1,39}):/u;
/** Skills in one line for each label they had in the person's own CV, the ones this job asks for first. */
function skillsSection(facts: TailorFact[], scorer: Scorer): CvSection | null {
  const groups = new Map<string, TailorFact[]>();
  for (const f of facts) {
    const quoted = (f.sourceQuote ?? "").replace(/\s+/g, " ").split(/\s\|\s/).find((part) => part.includes(f.title)) ?? "";
    const label = LABEL.exec(quoted)?.[1]?.trim() ?? "Skills";
    groups.set(label, [...(groups.get(label) ?? []), f]);
  }
  const last = (label: string) => (/^(?:languages?|bahasa)$/i.test(label) ? 1 : 0);
  const bullets = [...groups]
    .sort(([a], [b]) => last(a) - last(b))
    .flatMap(([label, list]) => {
      const ranked = list.map((f, i) => ({ f, i, n: scorer.matches(f.title).length })).sort((a, b) => b.n - a.n || a.i - b.i);
      const lines: CvEntry["bullets"] = [];
      for (let i = 0; i < ranked.length; i += LIMITS.factsPerLine) {
        const part = ranked.slice(i, i + LIMITS.factsPerLine).map((r) => r.f);
        lines.push({ id: newId(), text: `${label}: ${part.map((f) => cleanLine(f.title)).join(", ")}`.slice(0, LIMITS.bulletText), factIds: part.map((f) => f.id) });
      }
      return lines;
    })
    .slice(0, LIMITS.bullets);
  return bullets.length ? { id: newId(), title: "Skills", layout: "labels", entries: [{ id: newId(), heading: "", organization: "", dates: "", factIds: [], bullets }] } : null;
}

export type Tailored = { content: CvContent; leftOut: LeftOut[] };

/**
 * One CV for one job from confirmed facts. It chooses and orders, and never changes a word. Whatever does not
 * fit the page is returned, so the person can see it.
 */
export function tailor({ person, facts, job, template, today, previous }: TailorInput): Tailored {
  const scorer = scorerFor(job);
  const base = contentFromFacts(person, facts, today, Infinity);
  const tooMany: LeftOut[] = [];
  const kindOf = new Map(facts.map((f) => [f.id, f.kind]));
  const known = new Map((previous?.sections ?? []).flatMap((s) => s.entries.flatMap((e) => e.factIds.map((id) => [id, { place: e.place, url: e.url }] as const))));

  const entries = base.sections
    .flatMap((s) => s.entries)
    .filter((e) => e.factIds.length)
    .map((e) => {
      const kept = known.get(e.factIds[0]!);
      const ranked = e.bullets.map((b, i) => ({ b, i, n: scorer.score(b.text) })).sort((a, b) => b.n - a.n || a.i - b.i);
      // An entry holds twelve lines. The ones this job asks for least go, and are listed.
      tooMany.push(...ranked.slice(LIMITS.bullets).map(({ b }): LeftOut => ({ id: b.id, kind: "line", text: b.text })));
      return {
        ...e,
        ...(kept?.place ? { place: kept.place } : {}),
        ...(kept?.url ? { url: kept.url } : {}),
        bullets: ranked.slice(0, LIMITS.bullets).map(({ b }) => ({ ...b, text: emphasise(b.text, scorer) })),
      };
    });
  const of = (kind: Kind) => entries.filter((e) => kindOf.get(e.factIds[0]!) === kind);
  const bare = (e: CvEntry) => !e.organization && !e.bullets.length;
  const section = (title: string, list: CvEntry[], layout?: CvSection["layout"]): CvSection[] => (list.length ? [{ id: newId(), title, ...(layout ? { layout } : {}), entries: list.slice(0, LIMITS.entries) }] : []);
  const worth = (e: CvEntry) => scorer.score(`${e.heading}. ${e.organization}`) + (/\binternational\b/i.test(e.heading) ? 2 : 0);
  const byWorth = (list: CvEntry[]) => [...list].sort((a, b) => worth(b) - worth(a) || recency("", b.dates) - recency("", a.dates));
  const joinedBlock = template !== "standard";

  const sections: CvSection[] = ORDER[template].flatMap((kind) => {
    const list = of(kind);
    if (kind === "award") return section(TITLES.award, byWorth(list), "list");
    if (kind === "certification") return joinedBlock ? [] : section(TITLES.certification, byWorth(list), "list");
    if (kind === "project") return section(TITLES.project, byDate(list), list.every(bare) ? "line" : "compact");
    if (kind === "leadership" && joinedBlock) return section(TITLES.leadership, byDate(list.filter((e) => !bare(e))));
    return section(TITLES[kind], byDate(list));
  });
  if (joinedBlock) sections.push(...section("Activities", byDate(of("leadership").filter(bare)), "line"));
  const skills = skillsSection(facts.filter((f) => f.kind === "skill"), scorer);
  const certificates = joinedBlock ? of("certification") : [];
  if (certificates.length) sections.push({ id: newId(), title: skills ? "Skills and certification" : TITLES.certification, layout: "labels", entries: [...(skills?.entries ?? []), ...certificates].slice(0, LIMITS.entries) });
  else if (skills) sections.push(skills);

  const richer = previous && previous.contactLine.length > person.contactLine.length ? previous.contactLine : person.contactLine;
  const draft: CvContent = { fullName: person.fullName, contactLine: richer, summary: { text: "", factIds: [] }, sections };
  const summary = previous?.summary;
  // The person's own summary is kept only while every word of it still holds for these facts.
  if (summary && plainText(summary.text).trim() && !checkTruth({ content: { ...draft, sections: [], summary }, facts, job, today }).length) draft.summary = { ...summary, text: emphasise(summary.text, scorer) };

  const cuts = proposeCuts(draft, template, scorer) ?? [];
  const content = without(draft, cuts.map((c) => c.id));
  const used = new Set(draft.sections.flatMap((s) => s.entries.flatMap((e) => [...e.factIds, ...e.bullets.flatMap((b) => b.factIds)])));
  const unused = facts.filter((f) => !used.has(f.id)).map((f): LeftOut => ({ id: f.id, kind: "entry", text: [f.title, f.organization].filter(Boolean).join(", ") }));
  return { content: { ...content, sections: content.sections.filter((s) => s.entries.length > 0) }, leftOut: [...cuts, ...tooMany, ...unused] };
}
