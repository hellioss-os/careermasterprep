import type { FactInput } from "@/lib/ai/types";
import type { CvContent } from "@/lib/domain/cv";
import { blankContent, cleanLine } from "./content";
import { headingOf } from "./facts-from-text";
import { checkTruth, type TruthJob } from "./truth";

export type Header = { contactLine: string; summary: string };

const CONTACT = /\S+@\S+\.\w|\+?\d[\d\s()-]{7,}\d|linkedin\.com|https?:\/\//i;
const SUMMARY_HEADING = /^\W*(professional |career )?(summary|profile|about( me)?|ringkasan|profil|tentang( saya)?)\W*$/i;
const MAX_CONTACT = 300;
/** As many as a saved summary may name. */
const MAX_FACTS = 12;
const MAX_SUMMARY = 800;

/** The contact details and the opening paragraph of a CV, in its own words. Empty when they are not clearly there. */
export function readHeader(text: string): Header {
  const lines = text.split("\n").slice(0, 60).map((l) => l.trim());
  const contact: string[] = [];
  const prose: string[] = [];
  let inSummary = false;
  for (const line of lines) {
    if (!line || line.length > 600) continue;
    const kind = headingOf(line);
    if (SUMMARY_HEADING.test(line)) {
      inSummary = true;
      continue;
    }
    // The first real section ends the header. A "Contact" heading does not.
    if (kind || (kind === null && prose.length)) break;
    if (kind === null) continue;
    if (!inSummary && !prose.length && CONTACT.test(line) && line.length <= 200) contact.push(line);
    else if (inSummary || prose.length || (contact.length && line.length > 60)) prose.push(line);
  }
  const contactLine = cleanLine(contact.join(" | ").replace(/\s*[|•·]\s*(?:[|•·]\s*)*/g, " | ").replace(/^[\s|]+|[\s|]+$/g, ""));
  const summary = cleanLine(prose.join(" "));
  return { contactLine: contactLine.length <= MAX_CONTACT ? contactLine : "", summary: summary.length >= 60 && summary.length <= MAX_SUMMARY ? summary : "" };
}

/** What a new CV starts with: the person's latest CV first, then the top of the CV they uploaded. */
export function startingHeader({ email, previous, uploaded, facts, job, today }: { email: string; previous: CvContent | null; uploaded: string | null; facts: FactInput[]; job?: TruthJob; today: string }): { contactLine: string; summary: CvContent["summary"]; leftOut: string[] } {
  const read = uploaded ? readHeader(uploaded) : { contactLine: "", summary: "" };
  const own = previous && previous.contactLine.trim() !== email ? previous.contactLine.trim() : "";
  const contactLine = own || read.contactLine || email;
  if (previous?.summary.text.trim()) return { contactLine, summary: previous.summary, leftOut: [] };
  return { contactLine, ...supportedSummary(read.summary, facts, job, today, MAX_FACTS) };
}

/** Not after "M.A." or "Dr.", and not inside "3.82". */
const sentences = (s: string) => s.split(/(?<=[a-z\d)%][.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);

/**
 * The sentences of a summary that the confirmed facts support, each linked to the facts it needs. A sentence with
 * anything the check questions is left out whole, so the words that stay are the person's own.
 */
export function supportedSummary(summary: string, facts: FactInput[], job: TruthJob | undefined, today: string, maxFacts: number): { summary: CvContent["summary"]; leftOut: string[] } {
  const holds = (text: string, linked: FactInput[]) => {
    const content = { ...blankContent("", ""), summary: { text, factIds: linked.map((f) => f.id) } };
    return checkTruth({ content, facts, job, today }).length === 0;
  };
  const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []);
  const kept: string[] = [];
  const leftOut: string[] = [];
  let linked: FactInput[] = [];
  for (const sentence of sentences(summary)) {
    const own = words(sentence);
    const near = facts
      .map((f) => ({ f, n: [...words(`${f.title} ${f.organization} ${f.detail}`)].filter((w) => own.has(w)).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .map((x) => x.f);
    const text = [...kept, sentence].join(" ");
    let next = linked;
    for (const f of [null, ...near.filter((f) => !linked.includes(f))]) {
      if (f) next = [...next, f].slice(0, maxFacts);
      if (next.length && holds(text, next)) break;
    }
    if (!next.length || !holds(text, next)) {
      leftOut.push(sentence);
      continue;
    }
    // Drop what it does not need, so each link means something.
    for (const f of next.filter((f) => !linked.includes(f))) {
      const without = next.filter((x) => x !== f);
      if (without.length && holds(text, without)) next = without;
    }
    kept.push(sentence);
    linked = next;
  }
  return { summary: { text: kept.join(" "), factIds: kept.length ? linked.map((f) => f.id) : [] }, leftOut };
}
