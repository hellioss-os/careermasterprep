/** Bullets and summaries may hold `**bold**`. Nothing but the page itself may see the markers. */
export const plainText = (s: string) => s.replaceAll("**", "");

export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; link?: string };
export const runText = (runs: Run[]) => runs.map((r) => r.text).join("");

/** An opening marker without its partner is dropped, so it never prints. */
export function boldRuns(text: string): Run[] {
  const parts = text.split("**");
  const closed = parts.length % 2 === 1 ? parts.length : parts.length - 1;
  return parts.map((part, i) => ({ text: part, bold: i % 2 === 1 && i < closed })).filter((r) => r.text);
}

/** Puts bold on the selected words, or takes it off when all of them already have it. */
export function toggleBold(text: string, from: number, to: number): { text: string; from: number; to: number } {
  while (from < to && /\s/.test(text[from]!)) from++;
  while (to > from && /\s/.test(text[to - 1]!)) to--;
  if (from === to) return { text, from, to };
  // Positions are counted without the markers, so a selection may start or end in the middle of one.
  const letters: { ch: string; bold: boolean }[] = [];
  let start = 0;
  let end = 0;
  let bold = false;
  for (let i = 0; i < text.length; ) {
    if (i <= from) start = letters.length;
    if (i < to) end = letters.length + 1;
    if (text.startsWith("**", i)) {
      bold = !bold;
      if (i < to) end = letters.length;
      i += 2;
      continue;
    }
    letters.push({ ch: text[i]!, bold });
    i++;
  }
  const chosen = letters.slice(start, end);
  const on = !chosen.every((l) => l.bold);
  for (const l of chosen) l.bold = on;
  let out = "";
  let open = false;
  const at = { from: 0, to: 0 };
  letters.forEach((l, i) => {
    if (l.bold !== open) {
      out += "**";
      open = l.bold;
    }
    if (i === start) at.from = out.length;
    out += l.ch;
    if (i === end - 1) at.to = out.length;
  });
  return { text: open ? `${out}**` : out, ...at };
}
