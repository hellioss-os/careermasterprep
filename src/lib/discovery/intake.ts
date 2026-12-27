const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** The last month of each season in the north, where most of these programmes are run. */
const SEASONS: Record<string, number> = { spring: 5, summer: 9, autumn: 12, fall: 12, winter: 12 };
const WORD = `(?:${MONTHS.map((m) => `${m}[a-z]*`).join("|")}|${Object.keys(SEASONS).join("|")})`;
/** "Jul - Dec 26", "June/July 2026", "October 2026 Intake", "Summer 2026", "Jan to Jun 2027". */
const PERIOD = new RegExp(`\\b(?:${WORD}\\.?\\s*(?:-|–|—|/|to|until|&|and)\\s*)?(${WORD})\\.?\\s*,?\\s*(?:['’]?(\\d{2})\\b(?!\\s*(?:-|–)?\\s*month)|(20\\d{2})\\b)`, "gi");
const YEAR = /\b(20[12]\d)\b/g;

const monthOf = (word: string) => SEASONS[word.toLowerCase()] ?? MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;

/** True when the title names the period of the programme and all of it has passed. Without a year it says nothing. */
export function intakeOver(title: string, today: string): boolean {
  const ends = [...title.matchAll(PERIOD)].map((m) => `${m[3] ?? `20${m[2]}`}-${String(monthOf(m[1]!)).padStart(2, "0")}`);
  // "Winter 2026/27" and "2026-27" end in the second year.
  const years = [...[...title.matchAll(YEAR)].map((m) => m[1]!), ...[...title.matchAll(/\b20[12]\d\s*[/–-]\s*(\d{2})\b(?![/–-]?\d)/g)].map((m) => `20${m[1]}`)];
  const latest = ends.sort().at(-1);
  const year = years.sort().at(-1);
  // "Graduate Programme 2027 (applications from October 2026)" is about 2027.
  if (latest && (!year || year <= latest.slice(0, 4))) return latest < today.slice(0, 7);
  return year !== undefined && year < today.slice(0, 4);
}
