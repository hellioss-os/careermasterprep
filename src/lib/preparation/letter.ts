import type { CoverLetter, FactInput } from "@/lib/ai/types";
import { blankContent, cleanLine } from "@/lib/cv/content";
import { dateRange, isUnfinished, recency } from "@/lib/cv/dates";
import { claimsStatus } from "@/lib/cv/status-claims";
import { checkTruth, suggestStudyDates, type TruthJob } from "@/lib/cv/truth";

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
const mentions = (text: string, name: string, flags: string) => new RegExp(`(?<![\\p{L}\\d])${escape(name)}(?![\\p{L}\\d])`, flags).test(text);

/** Words that look ahead to the job. Only after one of these is naming it no claim about the person. */
const AHEAD = "(?:appl(?:y|ying) (?:for|to)|application (?:for|to)|interested in|suits|fits|relevant to|useful for|prepare[sd]? me for|bring (?:this|that|it|these|them|my \\w+) to)";
/** Having been with this employer, said without its name. */
const BEEN_THERE = /\b(?:work(?:ed|ing)?|intern(?:ed|ing|ship)?|employed|serv(?:ed|ing)|joined|been|was|were|help(?:ed|ing)|led|managed|spent|experience)\b[^.!?]{0,80}\b(?:there|here|you|your|(?:the|this) (?:company|firm|employer|organi[sz]ation))\b/i;
/** Too common to stand for one employer. */
const COMMON = /^(?:the|pt|cv|group|global|international|consulting|bank|national|new|first)$/i;

/**
 * The paragraph without the words that only say which job is applied for, or null when it says something about that
 * employer or title that the cited facts do not. "Applying for the role at Acme" may stand at the end of a sentence;
 * "at Acme I worked" and "at Acme, where I worked" are claims.
 */
function withoutTheJob(text: string, job: Basis["job"], cited: FactInput[]): string | null {
  const [title, company] = [job.title.trim(), job.company.trim()];
  const role = `(?:${[...(title ? [`${escape(title)}(?: (?:role|position|job|vacancy|opening))?`] : []), "role", "position", "job", "vacancy", "opening"].join("|")})`;
  const at = company ? `(?: (?:at|with) ${escape(company)})?` : "";
  const named = new RegExp(`\\b(${AHEAD}) (?:(?:the|a|an|this|your) )?(?:${role}${at}${company ? `|${escape(company)}` : ""})(?=\\s*(?:[.!?](?:\\s|$)|$))`, "giu");
  const rest = text.replace(named, "$1 this");
  const known = cited.map((f) => `${f.title} ${f.organization} ${f.detail}`).join("\n");
  // An employer is often called by the first word of its name.
  const short = company.split(/\s+/).find((w) => !COMMON.test(w)) ?? "";
  const unknown = (name: string, flags: string) => name.length > 1 && mentions(rest, name, flags) && !mentions(known, name, "iu");
  if (unknown(company, "iu") || unknown(short, "u") || unknown(title, "iu") || BEEN_THERE.test(rest)) return null;
  return rest;
}

/**
 * Keeps the paragraphs in which the truth check questions nothing, and adds the gap for the person's own reason.
 * Null when none is left.
 */
export function checkedLetter({ letter, job, facts, fullName, today, truthJob }: Basis & { letter: CoverLetter; truthJob: TruthJob }): string | null {
  const kept = letter.paragraphs.flatMap(({ text, factIds }) => {
    const plain = cleanLine(text.replaceAll("**", ""));
    // Nobody has looked at this yet, so a warning is reason enough. A fact cannot prove a legal status or a title at all.
    if (!plain || !factIds.length || claimsStatus(plain)) return [];
    const claims = withoutTheJob(plain, job, facts.filter((f) => factIds.includes(f.id)));
    if (claims === null) return [];
    const bullet = { id: "paragraph", text: claims, factIds };
    const content = { ...blankContent(fullName, ""), sections: [{ id: "letter", title: "Letter", entries: [{ id: "entry", heading: "", organization: "", dates: "", factIds: [], bullets: [bullet] }] }] };
    return checkTruth({ content, facts, job: truthJob, today }).length === 0 ? [plain] : [];
  });
  return kept.length ? wrap(fullName, [opening(job), REASON_GAP, ...kept]) : null;
}
