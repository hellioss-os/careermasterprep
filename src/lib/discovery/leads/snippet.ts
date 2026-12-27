import type { Evidence, Sponsorship } from "@/lib/domain/mobility";
import { readSponsorship, type PostingSource } from "../sponsorship";

export const ONLY_EXCERPT = "Only an excerpt of this vacancy is known. Read the vacancy itself for what it says about sponsorship and the right to work.";
const CUT_OFF = "The excerpt has these words but not all of the sentence, so it settles nothing.";

/** The sentences an excerpt shows from beginning to end. One that is cut off can go on with "only for" or "except". */
function wholeSentences(excerpt: string): string {
  const pieces = excerpt.split(/\s*(?:\.{3,}|…)\s*/);
  return pieces
    .map((piece, i) => {
      const from = i === 0 ? 0 : (/[.!?]\s/.exec(piece)?.index ?? piece.length) + 1;
      const last = i === pieces.length - 1 ? piece.length : Math.max(piece.lastIndexOf(". "), piece.lastIndexOf("! "), piece.lastIndexOf("? "), /[.!?]$/.test(piece) ? piece.length : -1) + 1;
      return piece.slice(from, Math.max(from, last)).trim();
    })
    .filter(Boolean)
    .join("\n");
}

/**
 * What an excerpt says about sponsorship. Only a plain and complete sentence settles anything. Silence never does, and
 * neither does a demand for a right to work, because the rest of the vacancy is not known.
 */
export function readSnippet(excerpt: string, source: PostingSource): Sponsorship {
  const whole = readSponsorship(wholeSentences(excerpt), source);
  const all = readSponsorship(excerpt, source);
  if ((whole.status === "explicit" || whole.status === "none") && all.status === whole.status) return whole;
  const note: Evidence = { claim: ONLY_EXCERPT, excerpt: "", sourceName: source.sourceName, sourceUrl: source.url, sourceDate: null, checkedOn: source.checkedOn, jurisdiction: source.countries.length === 1 ? source.countries[0]! : "" };
  const known = new Set(whole.evidence.map((e) => e.excerpt));
  return { status: "unknown", evidence: [note, ...whole.evidence, ...all.evidence.filter((e) => !known.has(e.excerpt)).map((e) => ({ ...e, claim: CUT_OFF }))].slice(0, 6) };
}
