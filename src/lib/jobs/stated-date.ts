import { todayIn } from "@/lib/dates";

const MONTHS: Record<string, number> = {};
[
  "jan january januari",
  "feb february februari",
  "mar march maret",
  "apr april",
  "may mei",
  "jun june juni",
  "jul july juli",
  "aug august agu agt agustus",
  "sep sept september",
  "oct october okt oktober",
  "nov november",
  "dec december des desember",
].forEach((names, i) => names.split(" ").forEach((n) => (MONTHS[n] = i + 1)));

export const MONTH_WORDS = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
export const monthNumber = (word: string) => MONTHS[word.toLowerCase()] ?? null;

function day(year: number, month: number, date: number): string | null {
  if (year < 2000 || year > 2100) return null;
  const at = new Date(Date.UTC(year, month - 1, date));
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === date ? at.toISOString().slice(0, 10) : null;
}

const PATTERN = new RegExp(
  [
    String.raw`(?<iy>\d{4})[-/.](?<im>\d{1,2})[-/.](?<id>\d{1,2})(?!\d)`,
    String.raw`(?<na>\d{1,2})[-/.](?<nb>\d{1,2})[-/.](?<ny>\d{4})(?!\d)`,
    String.raw`(?<dd>\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?[\s-]+(?<dm>${MONTH_WORDS})\b\.?,?[\s-]+(?<dy>\d{4})(?!\d)`,
    String.raw`\b(?<mm>${MONTH_WORDS})\b\.?\s+(?<md>\d{1,2})(?:st|nd|rd|th)?,?\s+(?<my>\d{4})(?!\d)`,
  ].join("|"),
  "gi",
);

/**
 * Reads a date only when it can mean one day. 03/04/2027 could be March or April, "31 January" has no
 * year, and two different dates in one value leave a choice, so each of those gives null.
 */
export function parseStatedDate(value: string): string | null {
  const found = new Set<string | null>();
  for (const { groups: g, index } of value.slice(0, 300).matchAll(PATTERN)) {
    if (!g || /\d/.test(value[index - 1] ?? "")) continue;
    if (g.iy) found.add(day(+g.iy, +g.im!, +g.id!));
    else if (g.dy) found.add(day(+g.dy, monthNumber(g.dm!)!, +g.dd!));
    else if (g.my) found.add(day(+g.my, monthNumber(g.mm!)!, +g.md!));
    else {
      const [a, b, y] = [+g.na!, +g.nb!, +g.ny!];
      if (a === b || a > 12) found.add(day(y, b, a));
      else if (b > 12) found.add(day(y, a, b));
      else found.add(null);
    }
  }
  return found.size === 1 ? [...found][0]! : null;
}

const MOMENT = /^\s*(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?\s*$/i;

/**
 * The last day a posting is still open for someone in `timeZone`. Midnight ends the day before it. A time with
 * an offset is one moment everywhere, so its date depends on where the person is.
 */
export function closingDay(value: string, timeZone: string): string | null {
  const m = MOMENT.exec(value);
  if (!m) return parseStatedDate(value);
  const [, date, time, offset] = m;
  const zone = offset && offset.length === 5 ? `${offset.slice(0, 3)}:${offset.slice(3)}` : offset;
  const at = Date.parse(`${date}T${time}:00${zone ?? "Z"}`);
  if (Number.isNaN(at)) return null;
  const before = new Date(at - 1);
  return zone ? todayIn(timeZone, before) : before.toISOString().slice(0, 10);
}
