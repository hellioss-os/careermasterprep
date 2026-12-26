/** Reads the free-text dates people put on a CV, so "Juni 2025" and "06/2025" compare equal. */

const MONTHS = [
  "jan(?:uary|uari)?", "feb(?:ruary|ruari)?", "mar(?:ch|et)?", "apr(?:il)?", "may|mei", "jun(?:e|i)?", "jul(?:y|i)?",
  "aug(?:ust)?|agu(?:stus)?|agt", "sept?(?:ember)?", "oct(?:ober)?|okt(?:ober)?", "nov(?:ember)?", "dec(?:ember)?|des(?:ember)?",
];
export const MONTH_PATTERN = MONTHS.join("|");
export const PRESENT_PATTERN = "present|now|current(?:ly)?|ongoing|today|sekarang|saat ini|kini";
const TOKEN = new RegExp(
  `(?<!\\p{L})(${MONTH_PATTERN})(?!\\p{L})\\.?,?(?:\\s*(\\d{4}))?|(?<!\\d)(0?[1-9]|1[0-2])[/.](\\d{4})(?!\\d)|(?<!\\d)((?:19|20)\\d{2})[-/](\\d{2})(?!\\d)|(?<!\\d)((?:19|20)\\d{2})(?!\\d)|(?<!\\p{L})(${PRESENT_PATTERN})(?!\\p{L})`,
  "giu",
);
const MONTH_RES = MONTHS.map((m) => new RegExp(`^(?:${m})$`, "iu"));
const MARKERS = /(?<!\p{L})(?:expected|anticipated|in progress|graduating|est\.?|estimated|diharapkan|perkiraan|estimasi|sedang berjalan|to|until|through|sampai|hingga|s\/d|sd)(?!\p{L})/giu;

export type DatePoint = { year: number | null; month: number | null; present: boolean };

export function parseDates(input: string): { points: DatePoint[]; rest: string } {
  const text = input.normalize("NFKC");
  const points: DatePoint[] = [];
  const rest = text
    .replace(TOKEN, (_all, month?: string, monthYear?: string, m1?: string, y1?: string, y2?: string, two?: string, y3?: string, present?: string) => {
      const add = (year: number | null, mo: number | null) => points.push({ year, month: mo, present: false });
      if (present) points.push({ year: null, month: null, present: true });
      else if (month) add(monthYear ? Number(monthYear) : null, MONTH_RES.findIndex((re) => re.test(month)) + 1);
      else if (m1) add(Number(y1), Number(m1));
      else if (y2) {
        // 2025-06 is a month; 2025-26 is two years.
        if (Number(two) >= 1 && Number(two) <= 12) add(Number(y2), Number(two));
        else {
          add(Number(y2), null);
          add(Math.floor(Number(y2) / 100) * 100 + Number(two), null);
        }
      } else if (y3) add(Number(y3), null);
      return " ";
    })
    .replace(MARKERS, " ")
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();
  // "Jun – Aug 2025": the first month borrows the year that follows.
  for (let i = points.length - 2; i >= 0; i--) {
    const p = points[i]!;
    if (!p.present && p.year === null) p.year = points[i + 1]!.year;
  }
  return { points, rest };
}

const signature = (points: DatePoint[]) => points.map((p) => (p.present ? "present" : `${p.year}-${p.month ?? ""}`)).join("|");

/** True when `dates` says the same as start and end. `endOnly` also accepts just the end, as on a degree. */
export function sameDates(dates: string, start: string, end: string, endOnly = false): boolean {
  const claim = parseDates(dates);
  const matches = (source: string) => {
    const s = parseDates(source);
    return signature(s.points) === signature(claim.points) && s.rest === claim.rest;
  };
  // "Aug 2025 – Aug 2025" and "Aug 2025" are the same month.
  return matches(`${start} - ${end}`) || (endOnly && end !== "" && matches(end)) || (start === end && matches(start));
}

export const EXPECTED = /(?<!\p{L})(?:expected|anticipated|in progress|graduating|diharapkan|perkiraan|estimasi|sedang berjalan)(?!\p{L})/iu;

/** `today` is YYYY-MM-DD. An end date in the future, or one marked expected or present, is not finished. */
export function isUnfinished(endDate: string, today: string): boolean {
  if (EXPECTED.test(endDate)) return true;
  const last = parseDates(endDate).points.at(-1);
  if (!last) return false;
  if (last.present) return true;
  const [year, month] = today.split("-").map(Number) as [number, number];
  return last.year !== null && (last.year > year || (last.year === year && last.month !== null && last.month > month));
}

/** A degree or course that has not finished. A certificate with years until it expires is finished already. */
export function isUnfinishedStudy(f: { kind: string; startDate: string; endDate: string }, today: string): boolean {
  if ((f.kind !== "education" && f.kind !== "certification") || !isUnfinished(f.endDate, today)) return false;
  if (f.kind === "education" || EXPECTED.test(f.endDate)) return true;
  const start = parseDates(f.startDate).points[0]?.year;
  const end = parseDates(f.endDate).points.at(-1)?.year;
  return !(start && end && start <= Number(today.slice(0, 4)) && end - start >= 2);
}

/** Ends this month, or some time this year: the date alone cannot say whether it is over. */
export function mayBeUnfinished(endDate: string, today: string): boolean {
  const last = parseDates(endDate).points.at(-1);
  if (!last || last.present || EXPECTED.test(endDate)) return false;
  const [year, month] = today.split("-").map(Number) as [number, number];
  return last.year === year && (last.month === null || last.month === month);
}

/** Larger is more recent. No date sorts last. */
export function recency(start: string, end: string): number {
  const last = parseDates(end).points.at(-1) ?? parseDates(start).points.at(-1);
  if (!last) return 0;
  return last.present ? 999_999 : (last.year ?? 0) * 100 + (last.month ?? 0);
}

export const dateRange = (start: string, end: string) => [start.trim(), end.trim()].filter(Boolean).filter((d, i, all) => i === 0 || d !== all[0]).join(" – ");
