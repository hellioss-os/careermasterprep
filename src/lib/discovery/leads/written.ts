import { normalise, oneLine } from "@/lib/jobs/text";

/*
 * A search index cuts titles short, and the address of a vacancy often holds the whole title without its punctuation.
 * These functions put the two together, using only words that one of them has.
 */

/** The words of an address part such as "graduate-analyst-at-acme". */
export function slugWords(part: string): string[] {
  let text = part;
  try {
    text = decodeURIComponent(part);
  } catch {
    // A broken escape. The part is read as it stands.
  }
  return normalise(text.replace(/[™®©]/g, " ")).split(" ").filter(Boolean);
}

/** The piece of the text that has exactly these words in a row, as it is written there. An address may say "and" for "&", or leave it out. */
export function writtenAs(wanted: string[], text: string): { text: string; end: number } | null {
  const words = wanted.filter((w) => w !== "and");
  if (!words.length) return null;
  const tokens = [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map((m) => ({ word: normalise(m[0]), at: m.index, end: m.index + m[0].length })).filter((t) => t.word !== "and");
  const at = tokens.findIndex((_, i) => words.every((w, j) => tokens[i + j]?.word === w));
  if (at === -1) return null;
  const start = tokens[at]!.at;
  let end = tokens[at + words.length - 1]!.end;
  const piece = text.slice(start, end);
  // "Internship (2027)" ends with its bracket.
  if (piece.lastIndexOf("(") > piece.lastIndexOf(")") && text[end] === ")") end++;
  // "Contoso N.V." and "L.E.K."
  if (text[end] === "." && /\.\p{L}$/u.test(piece)) end++;
  return { text: text.slice(start, end), end };
}

const MIXED: Record<string, string> = { tiktok: "TikTok", mckinsey: "McKinsey", jpmorganchase: "JPMorganChase", jpmorgan: "JPMorgan", linkedin: "LinkedIn", paypal: "PayPal", youtube: "YouTube", ebay: "eBay", bytedance: "ByteDance", openai: "OpenAI", grabtaxi: "GrabTaxi", loreal: "L’Oréal" };
const UPPER = new Set("ai ag asean bcg bi bnp bv cbre cfo crm csr dbs dhl ebrd emea erp esg esop eu ey fmcg fp fs gcc ghd gic hr hsbc ibm id ii ing it jll kpmg kpi ktp llc llp m&a mt nhs nri ntt ntuc nv ocbc odp plc pmo pr pt pwc qa rpa sa sap scb sea sme smbc sql tmt ubs uk uob us usa vp wsp wtw".split(" "));
const LOWER = new Set("and of the for in at to with or on by di dan untuk".split(" "));
/** Words of an address in ordinary writing. */
export function spelled(words: string[]): string {
  const last = words.at(-1);
  // "boston-consulting-group-bcg" was written "Boston Consulting Group (BCG)".
  if (last && words.length > 2 && last === words.slice(0, -1).map((w) => w[0]).join("")) return `${spelled(words.slice(0, -1))} (${last.toUpperCase()})`;
  return words
    .map((w, i) => (MIXED[w] ?? (UPPER.has(w) ? w.toUpperCase() : w === "s" && i > 0 ? "’s" : i > 0 && LOWER.has(w) ? w : w[0]!.toUpperCase() + w.slice(1))))
    .join(" ")
    .replaceAll(" ’s", "’s")
    .replace(/\b(\d{1,3}) 000\b/g, "$1,000");
}

/** A bracket whose end was cut off is taken out. */
const closed = (text: string) => (text.lastIndexOf("(") > text.lastIndexOf(")") ? `${text.slice(0, text.lastIndexOf("("))}${text.slice(text.lastIndexOf("(") + 1)}` : text);

/**
 * The words as one of the texts writes them. Where a text has only some of them in a row, its writing is used for those
 * and the rest comes from the address, so "Strategy and Execution (2027 ..." still becomes the whole title.
 */
const MOST_WORDS = 40;
export function restore(all: string[], texts: string[]): { text: string; seen: boolean } {
  const words = all.slice(0, MOST_WORDS);
  for (const text of texts) {
    const whole = writtenAs(words, text);
    if (whole) return { text: oneLine(whole.text), seen: true };
  }
  for (let n = words.length - 1; n >= Math.max(2, Math.ceil(words.length / 3)); n--)
    for (const text of texts)
      for (let i = 0; i + n <= words.length; i++) {
        const part = writtenAs(words.slice(i, i + n), text);
        if (part) return { text: closed(oneLine([spelled(words.slice(0, i)), part.text, spelled(words.slice(i + n))].filter(Boolean).join(" "))), seen: true };
      }
  return { text: spelled(words), seen: false };
}

export const isCut = (text: string) => /(\.\.\.|…)\s*$/.test(text);
/** Takes off what a platform adds to every title. */
export const withoutSite = (title: string) => oneLine(title).replace(/\s*[-–|]\s*(LinkedIn|Indeed(\.com)?|Glassdoor|Jobstreet|JobStreet|Glints|SEEK|Jobs)\s*$/i, "").trim();
