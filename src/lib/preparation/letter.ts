import type { CoverLetter, FactInput } from "@/lib/ai/types";
import { blankContent, cleanLine } from "@/lib/cv/content";
import { dateRange, isUnfinished, recency } from "@/lib/cv/dates";
import { blocks, checkTruth, suggestStudyDates, type TruthJob } from "@/lib/cv/truth";

/** Only the person knows this, so the app never writes it. Approval waits until it is replaced. */
export const REASON_GAP = "[Your reason: say in one or two sentences why you want this role at this employer.]";
export const hasGap = (letter: string) => /\[\s*your\s+reason/i.test(letter);

export const MAX_LETTER = 6000;
/** Room for what is known about one fact before the letter starts to repeat the CV. */
const DETAIL = 260;
const MAX_FACTS = 3;

type Basis = { job: { title: string; company: string }; facts: FactInput[]; fullName: string; today: string };

const opening = (job: Basis["job"]) => `I am applying for the ${job.title} role at ${job.company}.`;
const wrap = (fullName: string, parts: string[]) =>
  ["Dear hiring team,", ...parts, "My CV has the details. Thank you for reading my application.", ["Yours faithfully,", fullName.trim()].filter(Boolean).join("\n")].join("\n\n").slice(0, MAX_LETTER);

/** Whole sentences only, in the person's own words. */
function firstSentences(detail: string): string {
  const [first = "", ...rest] = cleanLine(detail).split(/(?<=[.;!?])\s+/);
  let text = first;
  for (const sentence of rest) {
    if (text.length + sentence.length + 1 > DETAIL) break;
    text += ` ${sentence}`;
  }
  return text;
}

function factLine(f: FactInput, today: string): string {
  const study = (f.kind === "education" || f.kind === "certification") && isUnfinished(f.endDate, today);
  const dates = study ? suggestStudyDates(f) : dateRange(f.startDate, f.endDate);
  const what = [f.title, f.organization].map(cleanLine).filter(Boolean).join(", ");
  const detail = firstSentences(f.detail);
  return `- ${what}${dates ? ` (${dates})` : ""}${detail ? `: ${detail}` : ""}`;
}

/** Facts that matched the job come first, then the kinds that say most, then the latest. */
function pick(facts: FactInput[], matched: string[]): FactInput[] {
  const kinds: FactInput["kind"][] = ["experience", "leadership", "project", "education", "award", "certification"];
  const value = (f: FactInput) => (matched.includes(f.id) ? 0 : 10) + kinds.indexOf(f.kind);
  return facts
    .filter((f) => f.kind !== "skill")
    .toSorted((a, b) => value(a) - value(b) || recency(b.startDate, b.endDate) - recency(a.startDate, a.endDate))
    .slice(0, MAX_FACTS);
}

/** A fixed outline without AI. Everything in it is a confirmed fact or the name of the job, apart from the marked gap. */
export function outlineLetter({ job, facts, fullName, today, matched }: Basis & { matched: string[] }): string {
  const chosen = pick(facts, matched);
  const skills = facts.filter((f) => f.kind === "skill").toSorted((a, b) => Number(matched.includes(b.id)) - Number(matched.includes(a.id)));
  const lines = chosen.map((f) => factLine(f, today));
  if (skills.length) lines.push(`- Skills: ${skills.slice(0, 6).map((f) => cleanLine(f.title)).join(", ")}`);
  return wrap(fullName, [opening(job), REASON_GAP, ...(lines.length ? [["What I bring to this role:", ...lines].join("\n")] : [])]);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Keeps the paragraphs in which the truth check finds nothing unsupported, and adds the gap for the person's own reason.
 * Null when none is left.
 */
export function checkedLetter({ letter, job, facts, fullName, today, truthJob }: Basis & { letter: CoverLetter; truthJob: TruthJob }): string | null {
  const named = [job.company, job.title].filter((s) => s.trim()).map((s) => new RegExp(escape(s), "gi"));
  const kept = letter.paragraphs.flatMap(({ text, factIds }) => {
    const plain = cleanLine(text.replaceAll("**", ""));
    // Naming the job applied for is no claim about the person.
    const claims = named.reduce((s, re) => s.replace(re, "this one"), plain);
    const bullet = { id: "paragraph", text: claims, factIds };
    const content = { ...blankContent(fullName, ""), sections: [{ id: "letter", title: "Letter", entries: [{ id: "entry", heading: "", organization: "", dates: "", factIds: [], bullets: [bullet] }] }] };
    return plain && factIds.length && blocks(checkTruth({ content, facts, job: truthJob, today })).length === 0 ? [plain] : [];
  });
  return kept.length ? wrap(fullName, [opening(job), REASON_GAP, ...kept]) : null;
}
