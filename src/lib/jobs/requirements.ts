import type { JobRequirements } from "@/lib/domain/fit";
import type { LANGUAGE_LEVELS } from "@/lib/domain/profile";
import { parseStatedDate, MONTH_WORDS, monthNumber } from "./stated-date";
import { SKILLS } from "./skills";
import { oneLine, windowAround } from "./text";

/*
 * Finds what a posting asks for, with the exact words. Everything here only reads: nothing in a
 * posting can change a rule, whatever it says.
 */

type Section = "ask" | "preferred" | "about" | "other";
type Segment = { text: string; section: Section };
type Level = (typeof LANGUAGE_LEVELS)[number];

export const DEGREES = ["school", "diploma", "bachelor", "master", "doctorate"] as const;
export type Degree = (typeof DEGREES)[number];
export const DEGREE_LABELS: Record<Degree, string> = {
  school: "a school certificate",
  diploma: "a diploma",
  bachelor: "a bachelor's degree",
  master: "a master's degree",
  doctorate: "a doctorate",
};

type Quoted = { quote: string; preferred: boolean };
export type Requirements = {
  skills: (Quoted & { name: string; dimension: "analytical" | "leadership" })[];
  /** Each entry is satisfied by any one of its languages. */
  languages: (Quoted & { anyOf: string[]; level: Level })[];
  degree: (Quoted & { level: Degree }) | null;
  grade: (Quoted & { minimum: number }) | null;
  graduation: (Quoted & { from: string | null; to: string | null; status: "new_graduate" | "final_year" | "penultimate_year" | null }) | null;
  minYears: (Quoted & { years: number }) | null;
  newGraduates: string | null;
  /** The words that turn new graduates away. */
  notNewGraduates: string | null;
  workAuthorization: (Quoted & { rule: "citizens" | "citizens_or_pr" | "right_to_work" }) | null;
  /** `offered` is null when the posting talks about sponsorship without saying either way. */
  sponsorship: (Quoted & { offered: boolean | null }) | null;
};

const PREFERRED = /\b(prefer(red|ably|ence)|nice[- ]to[- ]have|(is |are |be )?(a |an )?(strong |big |definite )?(plus|bonus|advantage(ous)?|asset)\b|desirable|good to have|ideally|priorit(y|ise|ize)|diutamakan|lebih disukai|nilai (tambah|plus))\b/i;
const REQUIRED = /\b(required?|must|mandatory|essential|at least|minimum|minimal|wajib|harus)\b/i;

const HEADINGS: [Section, RegExp][] = [
  ["preferred", /^(preferred|nice[- ]to[- ]have|bonus|good to have|desirable|nilai tambah)\b/i],
  ["ask", /\b(requirements?|qualifications?|who you are|what (we|you)\b.{0,25}(look|need|bring|have|do|value)|about you|your (profile|role|skills)|^(key |core |required |technical )?skills\b|responsibilit|the role|role overview|key (tasks|duties)|duties|job desc|^eligibility|must[- ]have|kualifikasi|persyaratan|syarat|tanggung jawab|tugas|deskripsi pekerjaan|kriteria)/i],
  ["about", /\b(about (us|the company|the firm|our)|who we are|our (story|company|firm|values|culture)|benefits?|perks|salary|compensation|life at|gaji|what we offer|why join|equal opportunity|how to apply|tentang (kami|perusahaan)|keuntungan|fasilitas|cara melamar)\b/i],
];

function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let section: Section = "other";
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^[\s\-•*·▪●–]+/, "").trim();
    if (!line) continue;
    const bullet = /^\s*[-•*·▪●–]/.test(raw) && !line.endsWith(":");
    if (!bullet && line.length <= 70 && !/[.!?;]$/.test(line)) {
      // "About you" is what they ask for and "About us" is not, so the order of HEADINGS matters.
      const kind = HEADINGS.find(([, pattern]) => pattern.test(line))?.[0];
      const looksLikeHeading = line.endsWith(":") || line.split(" ").length <= 6;
      if (looksLikeHeading && (kind || line.endsWith(":")) && !/\d/.test(line)) {
        section = kind ?? section;
        continue;
      }
    }
    for (const sentence of line.split(/(?<=[a-z\d)][.!?;])(?<!\b(?:e\.g|i\.e|etc|vs|no|incl)\.)\s+(?=[A-Z(])/)) {
      const words = sentence.trim().replace(/;$/, "");
      // Questions come from application forms: "Will you require sponsorship?" does not offer any.
      if (words && !words.endsWith("?")) out.push({ text: words, section });
    }
  }
  return out;
}

const quoteAt = (segment: Segment, at: number) => windowAround(segment.text, at, 300);
const isPreferred = (s: Segment) => (s.section === "preferred" && !REQUIRED.test(s.text)) || (PREFERRED.test(s.text) && !REQUIRED.test(s.text));
/** Required beats preferred, then the first one wins. */
const firstOf = <T extends Quoted>(found: T[]) => found.find((f) => !f.preferred) ?? found[0] ?? null;

function findSkills(parts: Segment[]): Requirements["skills"] {
  // When a posting has a requirements section, words elsewhere ("our leadership in retail") are not requests.
  const asks = parts.filter((p) => p.section === "ask" || p.section === "preferred");
  const pool = asks.length ? asks : parts.filter((p) => p.section !== "about");
  return SKILLS.flatMap(({ name, dimension, asked }) => {
    const found = pool.flatMap((p) => {
      const at = p.text.search(asked);
      return at === -1 ? [] : [{ name, dimension, quote: quoteAt(p, at), preferred: isPreferred(p) }];
    });
    const best = firstOf(found);
    return best ? [best] : [];
  });
}

const LANGUAGES: [string, string][] = [
  ["English", "english|(?:bahasa )?inggris"],
  ["Indonesian", "bahasa indonesia|indonesian|bahasa(?! (?:inggris|mandarin|jepang|korea|melayu|asing|jerman|prancis|arab))"],
  ["Mandarin", "mandarin(?: chinese)?|(?:bahasa )?mandarin|chinese|putonghua"],
  ["Cantonese", "cantonese"],
  ["Japanese", "japanese|bahasa jepang"],
  ["Korean", "korean|bahasa korea"],
  ["Malay", "bahasa melayu|bahasa malaysia|malay"],
  ["Tamil", "tamil"],
  ["Hindi", "hindi"],
  ["Thai", "thai"],
  ["Vietnamese", "vietnamese"],
  ["Tagalog", "tagalog|filipino"],
  ["Arabic", "arabic|bahasa arab"],
  ["French", "french|bahasa prancis"],
  ["German", "german|bahasa jerman"],
  ["Spanish", "spanish"],
  ["Portuguese", "portuguese"],
  ["Italian", "italian"],
  ["Dutch", "dutch"],
];
const LANGUAGE_WORD = new RegExp(`\\b(?:${LANGUAGES.map(([, p]) => `(${p})`).join("|")})\\b`, "gi");
/** "Chinese market" and "German company" are not languages here. */
const NOT_LANGUAGE = /^[\s-]+(markets?|compan(y|ies)|clients?|customers?|offices?|teams?|government|economy|banks?|firms?|subsidiar\w+|consumers?|brands?|citizens?|nationals?|nationalit\w+|law|tax|regulations?|embassy|culture|food|residents?)\b/i;
const LANGUAGE_CUE = /\b(fluen(t|cy|tly)|proficien(t|cy)|command of|speak(s|ers?|ing)?|spoken|writ(e|ten|ing)|verbal|oral|languages?|native|bilingual|mother tongue|conversational|business[- ]level|literate|literacy|knowledge of|skills?|berbahasa|bahasa|fasih|menguasai|lancar|lisan|aktif|pasif|communicat\w+|read)\b/i;

/** The language a name means, in one spelling. Unknown names are only lower-cased. */
export function languageName(typed: string): string {
  for (const [name, pattern] of LANGUAGES) if (new RegExp(`^(?:${pattern})$`, "i").test(typed.trim())) return name;
  return typed.trim().toLowerCase();
}

function findLanguages(parts: Segment[]): Requirements["languages"] {
  const found: Requirements["languages"] = [];
  for (const part of parts) {
    if (part.section === "about") continue;
    const hits = [...part.text.matchAll(LANGUAGE_WORD)]
      .filter((m) => !NOT_LANGUAGE.test(part.text.slice(m.index + m[0].length, m.index + m[0].length + 30)))
      // "Japanese or Korean, and for Japanese speakers N1" asks for one of two, not for Japanese as well.
      .filter((m) => !(/\bfor $/i.test(part.text.slice(0, m.index)) && /^ speakers\b/i.test(part.text.slice(m.index + m[0].length))))
      .map((m) => ({ name: LANGUAGES[m.slice(1).findIndex(Boolean)]![0], at: m.index, end: m.index + m[0].length }));
    // Names that stand together share what is said about them: "Mandarin, Japanese or Korean is a plus".
    const groups: (typeof hits)[] = [];
    for (const hit of hits) {
      const last = groups.at(-1);
      const gap = last && part.text.slice(last.at(-1)!.end, hit.at);
      if (last && gap && /^\s*(,|\/|&|and|or|dan|atau|both|\s)*\s*$/i.test(gap)) last.push(hit);
      else groups.push([hit]);
    }
    groups.forEach((group, i) => {
      const [start, end] = [group[0]!.at, group.at(-1)!.end];
      const before = part.text.slice(Math.max(groups[i - 1]?.at(-1)?.end ?? 0, start - 70), start);
      const after = part.text.slice(end, Math.min(groups[i + 1]?.[0]?.at ?? Infinity, end + 45));
      if (!LANGUAGE_CUE.test(before) && !LANGUAGE_CUE.test(after) && !LANGUAGE_CUE.test(part.text.slice(start, end))) return;
      if (/\b(not|no) (required|necessary|needed)\b|\btidak (wajib|harus)\b/i.test(after)) return;
      const bar = `${before} ${after}`;
      const level: Level = /\b(native|mother tongue)\b/i.test(bar)
        ? "native"
        : /\b(fluen\w+|excellent|fasih|lancar|bilingual)\b/i.test(bar)
          ? "fluent"
          : /\b(business|professional|proficien\w+|command|strong|good|working|aktif)\b/i.test(bar)
            ? "professional"
            : "basic";
      const preferred = PREFERRED.test(after) || (PREFERRED.test(before.split(/[,;]/).at(-1)!) && !REQUIRED.test(after)) || (part.section === "preferred" && !REQUIRED.test(part.text));
      const names = [...new Set(group.map((g) => g.name))];
      const either = /\b(or|atau)\b|\//i.test(part.text.slice(start, end));
      for (const anyOf of either ? [names] : names.map((n) => [n])) {
        const known = found.find((f) => f.anyOf.join() === anyOf.join());
        if (!known) found.push({ anyOf, level, preferred, quote: quoteAt(part, start) });
        else if (known.preferred && !preferred) Object.assign(known, { level, preferred, quote: quoteAt(part, start) });
      }
    });
  }
  return found.slice(0, 10);
}

const DEGREE_WORDS: [Degree, RegExp][] = [
  ["doctorate", /\bph\.?d\b|\bdoctora(l|te)\b|\bS3\b/i],
  ["master", /\bmaster[’']?s\b|\bmasters? (degree|of|in)\b|\bMBA\b|\bM\.?Sc\b|\bS-?2\b|\bmagister\b|\bpostgraduate (degree|qualification)\b/i],
  ["bachelor", /\bbachelor[’']?s?\b|\bB\.?Sc\b|\bB\.A\.|\bBBA\b|\bS-?1\b|\bsarjana\b|\bundergraduate (degree|students?|programme|program)\b|\b(university|college|honours) (degree|graduates?)\b|\bdegree in\b|\ba degree\b/i],
  ["diploma", /\bdiploma\b|\bD-?[34]\b/i],
  ["school", /\bhigh school\b|\bSMA\b|\bSMK\b|\ba[- ]levels?\b/i],
];
/** Every degree level the text names. */
export const degreesIn = (text: string) => DEGREE_WORDS.filter(([, pattern]) => pattern.test(text)).map(([level]) => level);

const NO_DEGREE = /\bno (\S+ ){0,2}(degree|diploma)\b|\b(degree|diploma)\b[^.]{0,20}\bnot (required|necessary|needed|a must)\b|\b(without|regardless of) (a |your )?(\S+ )?(degree|diploma)\b/i;
function findDegree(parts: Segment[]): Requirements["degree"] {
  const found = parts.flatMap((p) => {
    if (p.section === "about" || NO_DEGREE.test(p.text)) return [];
    // "Bachelor's or Master's degree" asks for the lower one. "Bachelor's required, Master's preferred" does too.
    const levels = degreesIn(p.text).sort((a, b) => DEGREES.indexOf(a) - DEGREES.indexOf(b));
    const level = levels[0];
    if (!level) return [];
    const at = p.text.search(DEGREE_WORDS.find(([l]) => l === level)![1]);
    return [{ level, quote: quoteAt(p, at), preferred: isPreferred(p) }];
  });
  return firstOf(found);
}

const GRADE = /\b(?:C?GPA|IPK)\b[^\d\n]{0,40}([0-4](?:[.,]\d{1,2})?)(?![\d.,]*\d)|\b([0-4][.,]\d{1,2})\s?(?:\/\s?4(?:[.,]0+)?)?\s?(?:C?GPA|IPK)\b/i;
/** Out of 5, 10 or 100, or in percent. */
export const OTHER_SCALE = /(?:\/|\bout of)\s?(5|10|100)\b|%/;
export function gradeIn(text: string): number | null {
  const m = GRADE.exec(text);
  const value = m && Number((m[1] ?? m[2])!.replace(",", "."));
  return value !== null && value > 0 && value <= 4 ? value : null;
}
function findGrade(parts: Segment[]): Requirements["grade"] {
  return firstOf(
    parts.flatMap((p) => {
      const minimum = gradeIn(p.text);
      // Grades out of 5 or in percent cannot be compared with grades out of 4.
      if (minimum === null || OTHER_SCALE.test(p.text)) return [];
      return [{ minimum, quote: quoteAt(p, p.text.search(GRADE)), preferred: isPreferred(p) }];
    }),
  );
}

const GRADUATING = /\b(graduating|graduation|graduated|graduates? (in|of|from|between|by|before|after|on)|graduate (in|between|by|before|after)\b|class of|complet(e|ing) (your|their|a|an) (\w+ ){0,3}(degree|studies)|lulus(an)?|kelulusan)\b/i;
const MONTH_YEAR = new RegExp(`(?:\\b(${MONTH_WORDS})\\b\\.?,?\\s+)?\\b(20\\d{2})\\b`, "gi");

function findGraduation(parts: Segment[]): Requirements["graduation"] {
  type Found = NonNullable<Requirements["graduation"]>;
  const found: Found[] = [];
  for (const part of parts) {
    const t = part.text;
    const at = t.search(GRADUATING);
    if (at !== -1) {
      const near = t.slice(at, at + 110);
      const dates = [...near.matchAll(MONTH_YEAR)].map((m) => ({ year: m[2]!, month: m[1] ? String(monthNumber(m[1])).padStart(2, "0") : null }));
      if (dates.length) {
        const starts = dates.map((d) => `${d.year}-${d.month ?? "01"}`).sort();
        const ends = dates.map((d) => `${d.year}-${d.month ?? "12"}`).sort();
        const before = dates.length === 1 && /\b(by|before|no later than|latest|until|up to|sebelum|paling lambat)\b/i.test(near);
        const after = dates.length === 1 && /\b(after|from|since|or later|onwards?|setelah|sejak|no earlier than)\b/i.test(near);
        found.push({ from: before ? null : starts[0]!, to: after ? null : ends.at(-1)!, status: null, quote: quoteAt(part, at), preferred: isPreferred(part) });
        continue;
      }
    }
    for (const [status, pattern] of [
      ["penultimate_year", /\bpenultimate[- ]year\b/i],
      ["final_year", /\b(final|last)[- ]year (\w+ )?(students?|undergraduates?|university)|\bmahasiswa (tingkat|semester) akhir\b/i],
      ["new_graduate", /\b(fresh|recent|new)[- ](graduates?|grads?)\b|\blulusan baru\b/i],
    ] as const) {
      const where = t.search(pattern);
      if (where !== -1) {
        const welcome = /\b(welcome|encouraged|may apply|can apply|dipersilakan|terbuka)\b/i.test(t);
        found.push({ from: null, to: null, status, quote: quoteAt(part, where), preferred: welcome || isPreferred(part) });
        break;
      }
    }
  }
  return found.find((f) => !f.preferred && (f.from || f.to)) ?? firstOf(found);
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const YEARS = new RegExp(`\\b(\\d{1,2}|${NUMBER_WORDS.join("|")})\\s?(\\+|(?:-|–|to|or|sampai|hingga)\\s?(?:\\d{1,2}|${NUMBER_WORDS.join("|")}))?\\s?(?:\\(\\d+\\)\\s?)?\\+?\\s?(?:years?|yrs?|tahun)\\b`, "gi");

function findYears(parts: Segment[]): Requirements["minYears"] {
  const found = parts.flatMap((p) => {
    if (p.section === "about" || !/\bexperiences?\b|\bexperienced\b|\bpengalaman\b|\bberpengalaman\b/i.test(p.text)) return [];
    return [...p.text.matchAll(YEARS)].flatMap((m) => {
      const clause = p.text.slice(Math.max(0, m.index - 45), m.index);
      const own = clause.split(/[,;(]/).at(-1)! + p.text.slice(m.index, m.index + m[0].length + 12);
      if (/\b(age|aged|old|usia|umur|berusia)\b/i.test(own) || /\b(maximum|max|maksimal|up to|no more than|less than|kurang dari)\s*$/i.test(clause)) return [];
      // "We have 30 years of experience" is about the firm.
      if (/\b(we|our|we've|firm|company|kami|perusahaan|founded|over|combined)\b/i.test(clause) && !/\b(you|candidates?|applicants?|at least|minimum|minimal|requires?)\b/i.test(clause)) return [];
      // "2 years of university education" is study, not work.
      if (/^\s*(of |in )?(full[- ]time |completed )?(a |an |your )?(university|college|higher|tertiary|undergraduate|bachelor\S*|degree|education|study|studies|studying|school\w*|kuliah|pendidikan)\b/i.test(p.text.slice(m.index + m[0].length))) return [];
      const word = m[1]!.toLowerCase();
      const years = /^\d/.test(word) ? Number(word) : NUMBER_WORDS.indexOf(word);
      // "5+ years in sales, ideally in software" asks for the years. Only the kind is a preference.
      const wish = `${clause.replace(/,\s*$/, "").split(/[,;(]/).at(-1)} ${p.text.slice(m.index).split(/[,;(]/)[0]}`.replace(/\b(years?|yrs?)\s+plus\b/i, "$1");
      // "Ideally, at least 3 years" and "we will appreciate your experience (3+ years)" are wishes, whatever else they say.
      const hoped = (/^\s*(ideally|preferably)\b/i.test(p.text) || /\bappreciate/i.test(p.text)) && m.index < 90;
      const loose = PREFERRED.test(wish) || /^[^,;(]*[,;(]\s*(is |are |but |would be )?(a |an )?(strongly |highly )?(preferred|desirable|plus|advantage)\b/i.test(p.text.slice(m.index));
      return years > 15 ? [] : [{ years, quote: quoteAt(p, m.index), preferred: (hoped || loose || (p.section === "preferred" && !REQUIRED.test(p.text))) && !/\b(required|must|mandatory|essential|wajib|harus)\b/i.test(p.text) }];
    });
  });
  const required = found.filter((f) => !f.preferred);
  return (required.length ? required : found).sort((a, b) => b.years - a.years)[0] ?? null;
}

const NEGATED = /\b(do(es)? not|don['’]t|need not|not (required|necessary|limited)|no need|regardless of|without regard|irrespective|tidak (perlu|harus))\b/i;
/** "Indonesian companies" and "fluent in Indonesian" are not about who may apply. */
const DEMONYM = String.raw`(?:singaporeans|indonesians|malaysians|(?<!\b(?:in|speak|spoken|written|read|write|bahasa|fluent|and|or|english)\s)(?:singaporean|indonesian|malaysian)(?!\s(?!citizen|national|or\b|and\b|only\b|pr)[a-z]))`;
const PEOPLE = String.raw`(?:citizens?\b|nationals\b|national\b(?!\s+(?:and|or|security|holidays?|insurance|parks?|banks?|health|level|mobility|sales|accounts?|average|standards?|team))|PRs?\b|permanent residents?|${DEMONYM}|WNI|warga negara)`;
const ONLY_THESE = new RegExp(
  [
    `${PEOPLE}[^.]{0,30}\\bonly\\b`,
    `\\bonly\\b[^.]{0,40}\\b${PEOPLE}`,
    `\\b(?:must|need to|required to|have to|harus|wajib)\\b[^.]{0,30}\\b(?:be|hold|seorang|berstatus)?[^.]{0,30}\\b${PEOPLE}`,
    `\\b(?:open|restricted|limited|available|terbuka)\\b[^.]{0,25}\\b(?:to|for|untuk|bagi)\\b[^.]{0,20}\\b${PEOPLE}`,
    `\\b${PEOPLE}[^.]{0,30}\\b(?:required|preferred|priority|diutamakan)\\b`,
    `\\b(?:priority|preference)\\b[^.]{0,40}\\b${PEOPLE}`,
    `^(?:seorang )?(?:warga negara indonesia|WNI)\\b`,
    `\\b(?:khusus|hanya)\\b[^.]{0,20}\\b(?:WNI|warga negara)`,
  ].join("|"),
  "i",
);
/**
 * "PR" is public relations unless it stands in capitals beside citizens, residents or a nationality, and a corporate
 * citizen is a company. The text keeps its length, so positions in it stay true.
 */
const withoutOtherMeanings = (text: string) =>
  text
    .replace(/\b(corporate|good|responsible) citizen(s|ship)?\b/gi, (m) => "_".repeat(m.length))
    .replace(/\bPRs?\b/gi, (m, at: number) =>
      m.startsWith("PR") && /\b(citizens?|residents?|nationals?|singapore(ans?)?|malaysians?|australians?|canadians?|hong kong|WNI)\b/i.test(text.slice(Math.max(0, at - 25), at + m.length + 25)) && !/^\s*(agenc|experience|professional|manager|team|media|and media|consult|campaign|firm|executive|specialist)/i.test(text.slice(at + m.length))
        ? m
        : "_".repeat(m.length),
    );
const RIGHT_TO_WORK =
  /\b(right to (live and )?work|work rights|(legally |already )?(authori[sz]ed|permitted|eligible|entitled) to work(?! (remotely|from home|flexibly|overtime))|work (authori[sz]ation|eligibility)|(valid|existing|current) (work|employment) (permit|pass|visa)|izin kerja|arbeitserlaubnis|arbeitsgenehmigung|werkvergunning|arbetstillstånd|permis de travail|autorisation de travail)\b/i;

const APPLIES_TO_PEOPLE = /\b(you|your|must|need|required?|requires|prerequisite|should|applicants?|candidates?|individuals|valid|legal(ly)?|full|current|existing|already|eligible|only)\b/i;

function findWorkAuthorization(parts: Segment[]): Requirements["workAuthorization"] {
  type Found = NonNullable<Requirements["workAuthorization"]>;
  const found = parts.flatMap((p): Found[] => {
    if (NEGATED.test(p.text)) return [];
    const plain = withoutOtherMeanings(p.text);
    const only = plain.search(ONLY_THESE);
    if (only !== -1) {
      const rule = /\bPRs?\b|permanent residen/i.test(plain) ? "citizens_or_pr" : "citizens";
      return [{ rule, quote: quoteAt(p, only), preferred: isPreferred(p) }];
    }
    const right = p.text.search(RIGHT_TO_WORK);
    // "Funding is aligned with work authorization" is about paperwork. A demand names a person or a need, or is a short line.
    if (right !== -1 && p.text.length > 60 && /\b(work authori[sz]ation|right)/i.test(p.text) && !APPLIES_TO_PEOPLE.test(p.text)) return [];
    return right === -1 || SPONSOR.test(p.text) ? [] : [{ rule: "right_to_work", quote: quoteAt(p, right), preferred: isPreferred(p) }];
  });
  return found.find((f) => !f.preferred && f.rule !== "right_to_work") ?? firstOf(found);
}

const SPONSOR = /\bsponsor(s|ed|ing|ship)?\b/i;
/** "We sponsor local sports teams" is not about work permits. */
const ABOUT_PERMITS =
  /\b(visas?|permits?|(work|employment) (pass(es)?|authori[sz]ations?|rights?)|pass(es)?|immigration|relocation|izin kerja)\b|\bsponsor (candidates|applicants|employees|you)\b|\bsponsorship (is|not|will|cannot|can)\b|\b(no|without|any|require|need) (\S+ ){0,2}sponsorship\b/i;
const REFUSED = /\b(not|no|unable|cannot|can['’]t|won['’]t|without|don['’]t|doesn['’]t|unavailable|never|tidak)\b/i;
/** Wording in which the employer itself does the sponsoring. A question or a request to applicants is no offer. */
const OFFERED =
  /\b(we|company|firm|employer)\b[^.?]{0,40}\bsponsor(s|ed|ing)?\b(?! (if|whether))|\b(provid|offer|includ|support)\w*\b[^.?]{0,40}\bsponsorship\b|\bsponsorship\b[^.?]{0,25}\b(available|provided|offered|possible|included)\b|\bwill sponsor\b/i;
function findSponsorship(parts: Segment[]): Requirements["sponsorship"] {
  const found = parts.flatMap((p) => {
    const at = p.text.search(SPONSOR);
    if (at === -1 || !ABOUT_PERMITS.test(p.text)) return [];
    const near = p.text.slice(Math.max(0, at - 90), at + 100);
    return [{ offered: REFUSED.test(near) ? false : OFFERED.test(near) ? true : null, quote: quoteAt(p, at), preferred: false }];
  });
  // If the posting says both, the refusal is the safer reading.
  return found.find((f) => f.offered === false) ?? found.find((f) => f.offered === null) ?? found[0] ?? null;
}

/** A field of a form with its answer, which can stand in the middle of one long line. */
const SPONSORSHIP_FIELD = /\b(?:available for |eligible for )?(?:work |employment )?(?:visa|permit) sponsorship(?: available)?\s*[?:]\s*(yes|no)\b(?! (?:longer|one)\b)/i;
function answeredField(description: string): Requirements["sponsorship"] {
  const m = SPONSORSHIP_FIELD.exec(description);
  return m && { offered: /yes/i.test(m[1]!), quote: m[0], preferred: false };
}

const NEW_GRADUATES = /\b(fresh|recent|new)[- ](graduates?|grads?)\b|\blulusan baru\b|\bno (prior |previous |work )*experience (is )?(required|needed|necessary)\b|\btanpa pengalaman\b/i;
const NOT_NEW_GRADUATES =
  /\b(not|never|except|excluding|unsuitable|bukan|tidak)\b[^.]{0,40}\b((fresh|recent|new)[- ](graduates?|grads?)|lulusan baru)\b|\b((fresh|recent|new)[- ](graduates?|grads?)|lulusan baru)\b[^.]{0,30}\b(not|cannot|tidak)\b/i;

export function findRequirements(description: string): Requirements {
  const parts = segments(description);
  const fresh = parts.filter((p) => p.section !== "about" && NEW_GRADUATES.test(p.text));
  const closed = fresh.find((p) => NOT_NEW_GRADUATES.test(p.text));
  const open = closed ? undefined : fresh[0];
  return {
    skills: findSkills(parts),
    languages: findLanguages(parts),
    degree: findDegree(parts),
    grade: findGrade(parts),
    graduation: findGraduation(parts),
    minYears: findYears(parts),
    newGraduates: open ? windowAround(open.text, 0, 300) : null,
    notNewGraduates: closed ? windowAround(closed.text, 0, 300) : null,
    workAuthorization: findWorkAuthorization(parts),
    sponsorship: answeredField(description) ?? findSponsorship(parts),
  };
}

const CLOSES = /\b(deadline|closing date|clos(es|ing) on|apply (by|before)|applications? close|batas (akhir|waktu|lamaran|pendaftaran)|tenggat|paling lambat)\b/i;
/** The posting's own words for a deadline, when they give the same day. */
export function deadlineQuote(description: string, deadline: string): string {
  const line = segments(description).find((s) => CLOSES.test(s.text) && parseStatedDate(s.text) === deadline);
  return line ? windowAround(line.text, line.text.search(CLOSES), 300) : "";
}

/** The shape kept with the job. */
export function toStored(r: Requirements): JobRequirements {
  const label = (text: string, q: Quoted) => ({ text: oneLine(q.preferred ? `${text} (preferred)` : text).slice(0, 400), quote: q.quote });
  const { from, to, status } = r.graduation ?? {};
  return {
    skills: r.skills.map((s) => label(s.name, s)),
    languages: r.languages.map((l) => ({ ...label(l.anyOf.join(" or "), l), language: l.anyOf.join(" or ").slice(0, 60) })),
    degree: r.degree && label(DEGREE_LABELS[r.degree.level], r.degree),
    graduation: r.graduation && label(from || to ? `Graduating ${from ? `from ${from}` : ""} ${to ? `until ${to}` : ""}` : (status ?? "").replace("_", " "), r.graduation),
    minYears: r.minYears && { ...label(`${r.minYears.years} years of experience`, r.minYears), years: r.minYears.years },
    workAuthorization: r.workAuthorization && label({ citizens: "Citizens", citizens_or_pr: "Citizens or permanent residents", right_to_work: "Right to work" }[r.workAuthorization.rule], r.workAuthorization),
    sponsorship: r.sponsorship && label(r.sponsorship.offered ? "Sponsorship offered" : "No sponsorship", r.sponsorship),
  };
}
