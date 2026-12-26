import type { CvContent, CvEntry } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { findRequirements } from "@/lib/jobs/requirements";
import { fieldsOf, SKILLS } from "@/lib/jobs/skills";
import { recency } from "./dates";
import { fitCv } from "./page";
import { numbersIn } from "./numbers";
import { hasWord, skillsIn } from "./skills";
import { plainText } from "./text";
import { SKILLS_HEADING, STUDY_HEADING, type TruthJob } from "./truth";

/** Scores a line for one job: skills the post asks for, the same kind of work, and a result with a number. */
export type Scorer = { score: (text: string) => number; /** Passages of the text the job asks for. */ matches: (text: string) => string[] };

export function scorerFor(job: TruthJob | null): Scorer {
  const asked = job ? findRequirements(job.description).skills.map((s) => ({ ...s, shape: SKILLS.find((k) => k.name === s.name)! })) : [];
  const named = (job?.skills ?? []).filter((s) => s.length <= 60);
  const tools = job ? skillsIn(job.description, "").map((s) => s.name) : [];
  const fields = fieldsOf(job?.title ?? "");
  const words = [...new Set([...tools, ...named])];
  return {
    score(input) {
      const text = plainText(input);
      let n = 0;
      for (const s of asked) if ((s.shape.shown ?? s.shape.asked).test(text)) n += s.preferred ? 1 : 2;
      for (const w of words) if (hasWord(text, w)) n += 2;
      if (fields.some((f) => fieldsOf(text).includes(f))) n += 2;
      if (numbersIn(text).length) n += 1;
      return n;
    },
    matches(input) {
      const text = plainText(input);
      const hits = [
        ...words.flatMap((w) => new RegExp(`(?<![\\p{L}\\d])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "iu").exec(text)?.[0] ?? []),
        ...asked.filter((s) => s.dimension === "analytical").flatMap((s) => s.shape.asked.exec(text)?.[0].trim() ?? []),
      ];
      return [...new Set(hits)].filter((h) => h.length > 1);
    },
  };
}

export type LeftOut = { id: string; kind: "line" | "entry"; text: string };
type Candidate = LeftOut & { worth: number; stage: number };

/** An award won across countries says more than one from a single campus. */
const WIDE = /\binternational\b/i;
const entryText = (e: CvEntry) => [e.heading, e.organization, ...e.bullets.map((b) => b.text)].join(". ");
const entryName = (e: CvEntry) => [e.heading, e.organization].filter(Boolean).join(", ") || "An entry without a name";

/** What to leave out first. Lines under a degree come last, and degrees and the skills section are never offered. */
export function dropOrder(content: CvContent, scorer: Scorer): LeftOut[] {
  const out: Candidate[] = [];
  const dates = content.sections.flatMap((s) => s.entries.map((e) => recency("", e.dates))).filter((n) => n > 0 && n < 999_999);
  const newest = Math.max(0, ...dates);
  for (const section of content.sections) {
    if (SKILLS_HEADING.test(section.title)) continue;
    const study = STUDY_HEADING.test(section.title);
    for (const e of section.entries) {
      const at = recency("", e.dates);
      // Up to two points for something current, one less for each year since.
      const fresh = at === 0 ? 0 : at === 999_999 ? 2 : Math.max(-3, 2 - (newest - at) / 100);
      const lines = e.bullets
        .filter((b) => plainText(b.text).trim())
        .map((b) => ({ b, worth: scorer.score(b.text) * 2 + fresh }))
        .sort((x, y) => y.worth - x.worth);
      lines.forEach(({ b, worth }, rank) => {
        // The best line of an entry goes only together with the entry. The second and third are worth more than a fourth.
        if (rank > 0 || study) out.push({ id: b.id, kind: "line", text: plainText(b.text), worth: worth + Math.max(0, 4 - 2 * rank), stage: study ? 1 : 0 });
      });
      if (!study) out.push({ id: e.id, kind: "entry", text: entryName(e), worth: scorer.score(entryText(e)) + fresh * 2 + (lines.length ? 3 : 0) + (WIDE.test(e.heading) ? 2 : 0), stage: 0 });
    }
  }
  // When two say as much, the one further down goes first: it is the older one. Ids are random, so they may not decide.
  const at = new Map(out.map((c, i) => [c, i]));
  return out.sort((a, b) => a.stage - b.stage || a.worth - b.worth || at.get(b)! - at.get(a)!).map(({ id, kind, text }) => ({ id, kind, text }));
}

export function without(content: CvContent, ids: Iterable<string>): CvContent {
  const gone = new Set(ids);
  return {
    ...content,
    sections: content.sections.map((s) => ({ ...s, entries: s.entries.filter((e) => !gone.has(e.id)).map((e) => ({ ...e, bullets: e.bullets.filter((b) => !gone.has(b.id)) })) })),
  };
}

/** The fewest of the least relevant lines and entries to leave out so that the CV fits. Null when that is not enough. */
export function proposeCuts(content: CvContent, template: CvTemplate, scorer: Scorer): LeftOut[] | null {
  if (!fitCv(content, template).over) return [];
  const order = dropOrder(content, scorer);
  const fits = (n: number) => !fitCv(without(content, order.slice(0, n).map((o) => o.id)), template).over;
  if (!fits(order.length)) return null;
  let low = 1;
  let high = order.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (fits(mid)) high = mid;
    else low = mid + 1;
  }
  // One that turned out not to matter goes back in, starting with the most relevant.
  const cuts = order.slice(0, low);
  for (let i = cuts.length - 1; i >= 0; i--) {
    const rest = cuts.filter((_, k) => k !== i);
    if (!fitCv(without(content, rest.map((o) => o.id)), template).over) cuts.splice(i, 1);
  }
  // An entry takes its lines with it, so they are not listed twice.
  const entries = new Map(content.sections.flatMap((s) => s.entries.map((e) => [e.id, new Set(e.bullets.map((b) => b.id))] as const)));
  const covered = new Set(cuts.filter((c) => c.kind === "entry").flatMap((c) => [...(entries.get(c.id) ?? [])]));
  return cuts.filter((c) => !covered.has(c.id));
}
