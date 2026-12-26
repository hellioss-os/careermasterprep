/** Zero-width, direction-changing and tag characters can hide text from the person while a program still reads it. */
const INVISIBLE = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff\u{e0000}-\u{e007f}]/gu;
// Postgres refuses NUL, and the others have no place in a job post.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

export const stripInvisible = (s: string) => s.replace(INVISIBLE, "").replace(CONTROL, "");

/** One line, single spaces. */
export const oneLine = (s: string) => stripInvisible(s).replace(/\s+/g, " ").trim();

/** Keeps paragraphs, trims lines, allows one blank line in a row. */
export function tidyParagraphs(s: string): string {
  const out: string[] = [];
  for (const raw of stripInvisible(s).replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (line || (out.length && out.at(-1))) out.push(line);
  }
  while (out.length && !out.at(-1)) out.pop();
  return out.join("\n");
}

/** At most `max` characters around position `at`, cut at spaces. The result is always an exact piece of `s`. */
export function windowAround(s: string, at: number, max: number): string {
  if (s.length <= max) return s;
  let start = Math.max(0, Math.min(at - Math.floor(max / 3), s.length - max));
  let end = start + max;
  if (start > 0) {
    const space = s.indexOf(" ", start);
    if (space !== -1 && space < at) start = space + 1;
  }
  if (end < s.length) {
    const space = s.lastIndexOf(" ", end);
    if (space > at) end = space;
  }
  return s.slice(start, end).trim();
}

/** Text written for a program rather than for an applicant. It is shown to the person and never acted on. */
export const hasInstructionText = (s: string) =>
  /\b(ignore|disregard|forget)\s+(all\s+|any\s+)?(the\s+|your\s+)?(previous|prior|above|earlier)\s+(instruction|prompt|rule|message)|\bsystem prompt\b|\b(as|if you are) an? (ai|language) (model|assistant)\b/i.test(s);

/** For comparing names: lower case, no accents, single spaces instead of punctuation. */
export const normalise = (s: string | null) =>
  (s ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
