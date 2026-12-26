import type { FactInput } from "@/lib/ai/types";
import type { CvContent, CvEntry, TruthIssue } from "@/lib/domain/cv";
import { EXPECTED, isUnfinished, isUnfinishedStudy, mayBeUnfinished, sameDates } from "./dates";
import { numbersIn, numbersNotIn } from "./numbers";
import { plainText } from "./text";
import { hasWord, isSkillWord, knowsSkill, levelsIn, skillsIn, splitSkills } from "./skills";

export type TruthJob = { title: string | null; company: string | null; description: string; skills?: string[] };
export type TruthInput = {
  content: CvContent;
  /** The person's confirmed facts, and nothing else. */
  facts: FactInput[];
  job?: TruthJob | null;
  /** YYYY-MM-DD */
  today: string;
};

const normal = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\d+#&]+/gu, " ")
    .trim();
const factText = (f: FactInput) => [f.title, f.organization, f.startDate, f.endDate, f.detail].filter(Boolean).join(". ");
const quoteList = (items: string[]) => [...new Set(items)].map((i) => `“${i}”`).join(", ");

export const SKILLS_HEADING = /\b(?:skills?|tools|languages?|keahlian|keterampilan|kemampuan|bahasa)\b/i;
export const STUDY_HEADING = /\b(?:education|academic|studies|pendidikan|akademik)\b/i;

const DEGREES: [string, RegExp][] = [
  ["a doctorate", /(?<!\p{L})(?:ph\.?d|doctorate|doctoral|doktor|s3)(?!\p{L})/iu],
  ["a master's degree", /(?<!\p{L})(?:master['’]?s|master of|master in|m\.?sc|mba|m\.?eng|magister|s2)(?!\p{L})/iu],
  ["a bachelor's degree", /(?<!\p{L})(?:bachelor(?:['’]?s)?|b\.?sc|b\.?a|bba|b\.?eng|b\.?com|sarjana|s1)(?!\p{L})/iu],
  ["a diploma", /(?<!\p{L})(?:diploma|d3|d4)(?!\p{L})/iu],
];
const HONOURS = /(?<!\p{L})(?:cum laude|summa|magna|first[- ]class|valedictorian|dean['’]?s list|with honou?rs|with distinction)(?!\p{L})/giu;
const FINISHED = /(?<!\p{L})(?:graduated|graduate of|graduate from|lulusan|(?:holds?|completed|earned|obtained|received)\s+(?:an?|my|the)\s+(?:\S+\s+){0,3}(?:degree|bachelor|master|diploma|mba|ph\.?d)\S*)/iu;

const STRONG: { word: string; claim: RegExp; fact: RegExp }[] = [
  { word: "led", claim: /(?<!\p{L})(?:led|headed|spearheaded|directed|memimpin|mengetuai)(?!\p{L})|^(?:lead|leading|heading|directing)(?!\p{L})/iu, fact: /(?<!\p{L})(?:led|lead|leader|leading|head|headed|director|directed|spearheaded|president|chair\w*|captain|memimpin|ketua|mengetuai|pemimpin|kepala)(?!\p{L})/iu },
  { word: "managed", claim: /(?<!\p{L})(?:managed|oversaw|supervised|mengelola|mengawasi)(?!\p{L})|^(?:manage|managing|oversee|overseeing|supervise|supervising)(?!\p{L})/iu, fact: /(?<!\p{L})(?:manag\w*|overs(?:aw|ee\w*)|supervis\w*|led|lead|head|headed|director|president|mengelola|mengawasi|manajer|pengelola|memimpin|ketua)(?!\p{L})/iu },
  { word: "owned", claim: /(?<!\p{L})(?:owned|solely|single-handedly)(?!\p{L})|^(?:own|owning)(?!\p{L})/iu, fact: /(?<!\p{L})(?:own\w*|solely|alone|single-handedly|sendiri)(?!\p{L})/iu },
  { word: "founded", claim: /(?<!\p{L})(?:founded|co-founded|founder|established|mendirikan|pendiri)(?!\p{L})/iu, fact: /(?<!\p{L})(?:co-?)?(?:found\w*|establish\w*|started|mendirikan|pendiri)(?!\p{L})/iu },
];
const WEAK = /(?<!\p{L})(support(?:ed|ing)?|assist(?:ed|ing|ant)?|help(?:ed|ing)?|contribut(?:ed|ing)|participat(?:ed|ing)|shadow(?:ed|ing)|membantu|mendukung|berkontribusi|berpartisipasi|asisten)(?!\p{L})/iu;

const PROPER = "\\p{Lu}[\\p{L}\\p{M}&'’.-]*\\p{L}";
const NAMED = [
  new RegExp(`(?<!\\p{L})(?:at|@)\\s+((?:${PROPER})(?:\\s+(?:${PROPER}))*)`, "gu"),
  new RegExp(`(?<!\\p{L})((?:PT|CV)\\.?\\s+(?:${PROPER})(?:\\s+(?:${PROPER}))*)`, "gu"),
  new RegExp(`(?<!\\p{L})((?:Universitas|Institut|Politeknik|University of)\\s+(?:${PROPER})(?:\\s+(?:${PROPER}))*)`, "gu"),
  new RegExp(`(?<!\\p{L})((?:${PROPER}\\s+)+(?:University|College|Institute|Inc|Ltd|Tbk|Group|Consulting|Partners|Bank))(?!\\p{L})`, "gu"),
];

/** Names of an employer or school that the text states and the sources do not. */
function namesNotIn(text: string, sources: string): string[] {
  const known = ` ${normal(sources)} `;
  const names = NAMED.flatMap((re) => [...text.matchAll(re)].map((m) => m[1]!));
  const missing = names.filter((n) => !known.includes(` ${normal(n)} `));
  return missing.filter((n, i) => !missing.some((o, j) => j !== i && o.includes(n) && (o !== n || j < i)));
}

const words = (s: string) => s.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];

/** The longest run of words shared with the job post, not counting names, titles and tools. */
function copiedRun(text: string, job: TruthJob, sources: string): string | null {
  const claim = words(text);
  const post = words(job.description);
  const own = ` ${words(sources).join(" ")} `;
  const names = new Set([...words(job.title ?? ""), ...words(job.company ?? "")]);
  let best: string | null = null;
  let bestCount = 4;
  // For each word of the post: how long a shared run ends there, and how many of its words count.
  let previous = { length: new Uint32Array(post.length + 1), counted: new Uint32Array(post.length + 1) };
  claim.forEach((word, i) => {
    const counts = names.has(word) || isSkillWord(word) ? 0 : 1;
    const row = { length: new Uint32Array(post.length + 1), counted: new Uint32Array(post.length + 1) };
    post.forEach((other, j) => {
      if (other !== word) return;
      row.length[j + 1] = previous.length[j]! + 1;
      row.counted[j + 1] = previous.counted[j]! + counts;
      if (row.counted[j + 1]! <= bestCount) return;
      const run = claim.slice(i + 1 - row.length[j + 1]!, i + 1).join(" ");
      if (own.includes(` ${run} `)) return;
      best = run;
      bestCount = row.counted[j + 1]!;
    });
    previous = row;
  });
  return best;
}

/** The same content without the bold markers, which are not words. */
export const unmarked = (c: CvContent): CvContent => ({
  ...c,
  summary: { ...c.summary, text: plainText(c.summary.text) },
  sections: c.sections.map((s) => ({ ...s, entries: s.entries.map((e) => ({ ...e, bullets: e.bullets.map((b) => ({ ...b, text: plainText(b.text) })) })) })),
});

/** True for a claim with nothing in it. Such lines are not checked and not exported. */
export const isBlankEntry = (e: CvEntry) => !e.heading.trim() && !e.organization.trim() && !e.dates.trim();

/**
 * Checks every line of a CV against the confirmed facts it cites. Blocks stop export; warnings ask the
 * person to look again. Follows docs/REUSE_AUDIT.md section 2.3.
 */
export function checkTruth({ content: marked, facts, job, today }: TruthInput): TruthIssue[] {
  const content = unmarked(marked);
  const issues: TruthIssue[] = [];
  const byId = new Map(facts.map((f) => [f.id, f]));
  const everything = facts.map(factText).join("\n");
  const add = (level: TruthIssue["level"], code: TruthIssue["code"], targetId: string, message: string) => issues.push({ level, code, targetId, message });

  /** The confirmed facts a line cites, after reporting missing ones. Null when there is nothing to check against. */
  const cite = (targetId: string, factIds: string[]): FactInput[] | null => {
    if (factIds.length === 0) {
      add("block", "no_source", targetId, "No fact supports this line. Link the career fact it comes from, or delete the line.");
      return null;
    }
    const cited = factIds.flatMap((id) => byId.get(id) ?? []);
    if (cited.length < factIds.length) {
      add("block", "unknown_source", targetId, "A fact linked here is not one of your confirmed facts. It may have been deleted or not confirmed yet. Remove the link, or confirm the fact on the Career facts page.");
    }
    return cited.length ? cited : null;
  };

  const checkText = (targetId: string, text: string, factIds: string[], context: { skillsList: boolean; entryFacts: FactInput[] }) => {
    const cited = cite(targetId, factIds);
    const missingSkills = new Set<string>();
    for (const s of skillsIn(text, everything)) if (!s.known) missingSkills.add(s.name);
    for (const s of job?.skills ?? []) if (words(s).length <= 4 && hasWord(text, s) && !knowsSkill(s, everything)) missingSkills.add(s);

    if (cited) {
      const sources = cited.map(factText);
      const source = sources.join("\n");
      const numbers = numbersNotIn(text, sources);
      if (numbers.length) {
        const many = numbers.length > 1;
        add(
          "block",
          "number_not_in_source",
          targetId,
          `${quoteList(numbers.map((n) => n.text))} ${many ? "are" : "is"} not in the linked ${cited.length > 1 ? "facts" : "fact"}. Use the ${many ? "numbers" : "number"} exactly as the fact states ${many ? "them" : "it"}, or link the fact that has ${many ? "them" : "it"}.`,
        );
      }

      const names = namesNotIn(text, source);
      if (names.length) {
        const elsewhere = names.every((n) => ` ${normal(everything)} `.includes(` ${normal(n)} `));
        add("block", "identity_mismatch", targetId, `${quoteList(names)} is not named in the linked ${cited.length > 1 ? "facts" : "fact"}. ${elsewhere ? "Another confirmed fact names it, so link that one too." : "Correct the name, or link the fact that has it."}`);
      }
      for (const [label, re] of DEGREES) {
        if (re.test(text) && !re.test(source)) add("block", "identity_mismatch", targetId, `This line mentions ${label}, but no linked fact does. Link the education fact, or remove it.`);
      }
      const honours = (text.match(HONOURS) ?? []).filter((h) => !normal(source).includes(normal(h)));
      if (honours.length) add("block", "identity_mismatch", targetId, `${quoteList(honours)} is not in the linked fact. Remove it, or add it to the fact if it is true.`);

      const unfinished = [...cited, ...context.entryFacts].find((f) => isUnfinishedStudy(f, today));
      if (unfinished && FINISHED.test(text) && !EXPECTED.test(text)) {
        add("block", "unfinished_not_marked", targetId, `This reads as if “${unfinished.title}” is finished. Add “Expected” with the date, or “In progress”.`);
      }

      const unsure = [...cited, ...context.entryFacts].find((f) => f.kind === "education" && mayBeUnfinished(f.endDate, today));
      if (!unfinished && unsure && FINISHED.test(text) && !EXPECTED.test(text)) add("warn", "unfinished_not_marked", targetId, askFinished(unsure));

      for (const { word, claim, fact } of STRONG) {
        const said = claim.exec(text)?.[0];
        if (!said || fact.test(source)) continue;
        const weak = WEAK.exec(source)?.[1];
        add("warn", "overclaimed_role", targetId, `“${said}” is stronger than the fact, which ${weak ? `says “${weak.toLowerCase()}”` : `does not say you ${word} it`}. Use the fact's own verb, or correct the fact if you did.`);
        break;
      }

      const levels = levelsIn(text).filter((l) => !hasWord(source, l));
      if (levels.length && (context.skillsList || skillsIn(text, "").length > 0)) {
        add("block", "skill_not_in_facts", targetId, `The linked fact does not say ${quoteList(levels)}. Remove the level, or add it to the fact if it is true.`);
      }
      if (job) {
        const copied = copiedRun(text, job, source);
        if (copied) add("warn", "copied_from_job", targetId, `“${copied}” is copied from the job post. Say it in your own words.`);
      }
    }

    if (context.skillsList) {
      for (const item of splitSkills(text)) {
        const bare = item.replace(/\([^)]*\)/g, "").replace(new RegExp(`\\b(?:${levelsIn(item).join("|") || "$^"})\\b`, "gi"), "").trim();
        if (bare && !knowsSkill(bare, everything) && ![...missingSkills].some((m) => hasWord(bare, m))) missingSkills.add(bare);
      }
    }
    if (missingSkills.size) {
      add("block", "skill_not_in_facts", targetId, `${quoteList([...missingSkills])} ${missingSkills.size > 1 ? "are" : "is"} in none of your confirmed facts. Remove ${missingSkills.size > 1 ? "them" : "it"}, or add a fact on the Career facts page first.`);
    }
  };

  const checkIdentity = (entry: CvEntry, cited: FactInput[]) => {
    const same = (a: string, b: string) => normal(a) === normal(b);
    const compare = (f: FactInput) => {
      const { heading, organization, dates } = entry;
      // Some people put the employer first, so either order is fine as long as both belong to one fact.
      const fits = (a: string, b: string) => ({ heading: !heading.trim() || same(heading, a), organization: !organization.trim() || same(organization, b) });
      const straight = fits(f.title, f.organization);
      const swapped = fits(f.organization, f.title);
      const names = Number(swapped.heading) + Number(swapped.organization) > Number(straight.heading) + Number(straight.organization) ? { ...swapped, flipped: true } : { ...straight, flipped: false };
      const endOnly = f.kind !== "experience" && f.kind !== "leadership";
      return { f, ...names, dates: !dates.trim() || sameDates(dates, f.startDate, f.endDate, endOnly) };
    };
    const score = (r: ReturnType<typeof compare>) => Number(r.heading) * 2 + Number(r.organization) * 2 + Number(r.dates);
    const best = cited.map(compare).sort((a, b) => score(b) - score(a))[0]!;
    const { f, flipped } = best;
    const wrong: string[] = [];
    const say = (ok: boolean, label: string, written: string, fact: string) => {
      if (!ok) wrong.push(fact ? `The ${label} is “${written.trim()}” here but “${fact}” in the fact.` : `The fact has no ${label}, but this entry says “${written.trim()}”.`);
    };
    say(best.heading, flipped ? "organisation" : "title", entry.heading, flipped ? f.organization : f.title);
    say(best.organization, flipped ? "title" : "organisation", entry.organization, flipped ? f.title : f.organization);
    say(best.dates, "date", entry.dates, [f.startDate, f.endDate].filter(Boolean).join(" – "));
    const place = normal(entry.place ?? "");
    if (place && !cited.some((c) => ` ${normal(factText(c))} `.includes(` ${place} `))) add("warn", "identity_mismatch", entry.id, `The place “${entry.place!.trim()}” is not in the linked fact. Check that it is right.`);
    if (wrong.length) add("block", "identity_mismatch", entry.id, `${wrong.join(" ")} Make them match, or correct the fact first.`);
  };

  if (content.summary.text.trim()) {
    checkText("summary", content.summary.text, content.summary.factIds, { skillsList: false, entryFacts: [] });
  }

  for (const section of content.sections) {
    const skillsSection = SKILLS_HEADING.test(section.title);
    const inTitle = numbersIn(section.title);
    if (inTitle.length) add("block", "number_not_in_source", section.id, `A section title cannot state a number, because no fact can support it. Move ${quoteList(inTitle.map((n) => n.text))} into a line below.`);

    for (const entry of section.entries) {
      const bullets = entry.bullets.filter((b) => b.text.trim());
      const entryFacts = entry.factIds.flatMap((id) => byId.get(id) ?? []);
      // Under a skills heading, "Tools" or "Languages" is a label for the lines below, not an employer or a degree.
      const label = skillsSection && !entry.organization.trim() && !entry.dates.trim() && /^[\p{L}\s&/]+$/u.test(entry.heading.trim()) && SKILLS_HEADING.test(entry.heading) && bullets.length > 0;
      if (!isBlankEntry(entry) && !label) {
        const cited = cite(entry.id, entry.factIds);
        if (cited) {
          checkIdentity(entry, cited);
          const study = cited.find((f) => isUnfinishedStudy(f, today));
          const marked = EXPECTED.test([entry.heading, entry.organization, entry.dates].join(" "));
          if (study && !marked) {
            add("block", "unfinished_not_marked", entry.id, `“${study.title}” is not finished. Write “Expected” before the end date, or “In progress”, for example “${suggestStudyDates(study)}”.`);
          } else if (!study && !marked && cited.some((f) => f.kind === "education" && mayBeUnfinished(f.endDate, today))) {
            add("warn", "unfinished_not_marked", entry.id, askFinished(cited.find((f) => f.kind === "education")!));
          } else if (!study && STUDY_HEADING.test(section.title) && !marked && isUnfinished(entry.dates, today)) {
            add("block", "unfinished_not_marked", entry.id, "This study has not finished yet. Write “Expected” before the end date, or “In progress”.");
          }
        }
      }
      for (const bullet of bullets) {
        const cited = bullet.factIds.flatMap((id) => byId.get(id) ?? []);
        const skillsList = skillsSection || (cited.length > 0 && cited.every((f) => f.kind === "skill"));
        checkText(bullet.id, bullet.text, bullet.factIds, { skillsList, entryFacts });
      }
    }
  }
  return issues;
}

const askFinished = (f: FactInput) => `“${f.title}” ends about now. If you have not finished it, write “Expected” before the date.`;

/** The dates of an unfinished degree, written the way the check asks for. */
export function suggestStudyDates(f: Pick<FactInput, "startDate" | "endDate">): string {
  const end = f.endDate.trim();
  if (EXPECTED.test(end)) return [f.startDate.trim(), end].filter(Boolean).join(" – ");
  if (/\d{4}/.test(end)) return [f.startDate.trim(), `Expected ${end}`].filter(Boolean).join(" – ");
  return `${[f.startDate.trim(), end].filter(Boolean).join(" – ")} (In progress)`;
}

export const blocks = (issues: TruthIssue[]) => issues.filter((i) => i.level === "block");
