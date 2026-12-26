import type { FactInput } from "@/lib/ai/types";
import { MONTH_PATTERN, PRESENT_PATTERN } from "./dates";
import { splitSkills } from "./skills";

/**
 * Suggests career facts from the text of a CV by fixed rules. It skips anything it cannot read with
 * confidence: the person can add a missing fact, but a wrong one costs them trust in the rest.
 */
export type SuggestedFact = Omit<FactInput, "id"> & {
  /** A passage copied exactly from the text. */
  sourceQuote: string;
};
type Kind = FactInput["kind"];

const HEADINGS: [Kind | null, string[]][] = [
  ["experience", ["experience", "work experience", "working experience", "professional experience", "relevant experience", "internship experience", "internships", "internship", "employment", "employment history", "work history", "career history", "pengalaman", "pengalaman kerja", "pengalaman profesional", "pengalaman magang", "riwayat pekerjaan", "magang"]],
  ["education", ["education", "education background", "educational background", "academic background", "academic history", "pendidikan", "riwayat pendidikan", "latar belakang pendidikan", "pendidikan formal"]],
  ["leadership", ["leadership", "leadership experience", "leadership and activities", "leadership and organizational experience", "organizational experience", "organisational experience", "organization experience", "organizations", "activities", "extracurricular", "extracurricular activities", "extracurriculars", "volunteering", "volunteer experience", "volunteer work", "pengalaman organisasi", "organisasi", "riwayat organisasi", "kepemimpinan", "kepanitiaan", "kegiatan organisasi", "pengalaman sukarelawan"]],
  ["project", ["projects", "project", "academic projects", "selected projects", "project experience", "consulting projects", "proyek", "pengalaman proyek", "projek"]],
  ["skill", ["skills", "technical skills", "hard skills", "key skills", "core skills", "skills and tools", "tools", "software", "skills and interests", "skills and languages", "additional skills", "keahlian", "keterampilan", "kemampuan", "kemampuan teknis", "keahlian teknis"]],
  ["award", ["awards", "honors", "honours", "honors and awards", "awards and honors", "awards and achievements", "achievements", "scholarships", "competitions", "penghargaan", "prestasi", "beasiswa", "penghargaan dan prestasi"]],
  ["certification", ["certifications", "certification", "certificates", "licenses and certifications", "courses and certifications", "sertifikasi", "sertifikat", "sertifikasi dan pelatihan", "pelatihan dan sertifikasi"]],
  [null, ["summary", "professional summary", "career summary", "profile", "about", "about me", "objective", "career objective", "contact", "contact information", "personal information", "personal details", "references", "languages", "language", "interests", "hobbies", "publications", "additional information", "soft skills", "ringkasan", "profil", "tentang saya", "tentang", "tujuan karier", "kontak", "data pribadi", "informasi pribadi", "referensi", "bahasa", "minat", "hobi", "informasi tambahan"]],
];
const HEADING_KIND = new Map(HEADINGS.flatMap(([kind, names]) => names.map((n) => [n, kind] as const)));

const headingOf = (line: string): Kind | null | undefined => {
  if (line.length > 60) return undefined;
  const key = line.toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return HEADING_KIND.get(key);
};

const POINT = `(?:(?:expected|anticipated|diharapkan|perkiraan|estimasi)\\s+)?(?:(?:\\d{1,2}\\s+)?(?:${MONTH_PATTERN})\\.?,?\\s+\\d{4}|(?:0?[1-9]|1[0-2])/\\d{4}|(?:19|20)\\d{2})`;
const OPEN = `(?:${PRESENT_PATTERN})`;
const TAIL = "(?:\\s*\\((?:expected|anticipated|in progress|diharapkan|sedang berjalan)\\))?";
const DASH = "\\s*(?:-|–|—|−|to|until|sampai(?: dengan)?|hingga|s\\/d|s\\.d\\.)\\s*";
const RANGE = new RegExp(`(?<![\\p{L}\\d])\\(?((?:${POINT})|(?:${MONTH_PATTERN})\\.?)${DASH}((?:${POINT}|${OPEN})${TAIL})(?![\\p{L}\\d/])\\)?`, "iu");
const SINGLE = new RegExp(`(?<![\\p{L}\\d/])\\(?(${POINT}${TAIL})(?![\\p{L}\\d/])\\)?`, "iu");

const ROLE = /(?<!\p{L})(?:intern(?:ship)?|analyst|consultant|associate|assistant|manager|director|president|vice|head|lead|leader|coordinator|officer|staff|member|volunteer|secretary|treasurer|chair(?:man|person|woman)?|founder|co-founder|engineer|developer|designer|specialist|executive|representative|supervisor|administrator|tutor|teacher|lecturer|researcher|trainee|ambassador|mentor|captain|delegate|editor|writer|strategist|planner|advisor|adviser|accountant|auditor|cashier|freelancer?|magang|analis|konsultan|asisten|manajer|direktur|ketua|wakil|kepala|koordinator|anggota|sekretaris|bendahara|relawan|pendiri|pengajar|guru|peneliti|panitia|divisi|staf|karyawan)(?!\p{L})/iu;
const COMPANY = /(?<!\p{L})(?:PT|CV|Tbk|Ltd|LLC|LLP|Inc|Pte|Corp(?:oration)?|Company|Co|Group|Bank|Universitas|University|Institut|Institute|Foundation|Yayasan|Agency|Ministry|Kementerian|Club|Association|Society|Himpunan|Badan|BEM|Komunitas|Community|Council|School|Partners|Consulting|Advisory)(?!\p{L})/u;
const DEGREE = /(?<!\p{L})(?:bachelor(?:['’]?s)?|b\.?sc|b\.?a|bba|b\.?eng|b\.?com|master(?:['’]?s)?|m\.?sc|mba|m\.?a|ph\.?d|doctor(?:ate)?|diploma|degree|undergraduate|exchange (?:program(?:me)?|semester|student)|student exchange|sarjana|magister|s1|s2|s3|d3|d4|a[- ]levels?|high school diploma|international baccalaureate|ipa|ips|jurusan|program studi)(?!\p{L})/iu;
const SCHOOL = /(?<!\p{L})(?:universitas|university|institut(?:e)?|politeknik|polytechnic|college|school|sekolah|sma|smk|sman|academy|akademi|NUS|NTU|SMU|ITB|UGM)(?!\p{L})/iu;
const BULLET = /^\s*(?:[•●▪◦‣■○∙·*]|[-–—](?=\s)|o(?=\s)|\d{1,2}[.)](?=\s))\s*/u;

const MAX_LINE = 600;
type Line = { text: string; start: number; end: number; bullet: boolean; range: RegExpExecArray | null; blankBefore: boolean };

const strip = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,;|–—-]+|[\s,;|–—-]+$/gu, "").trim();
const segments = (s: string) => s.split(/\t+|\s{3,}|\s*\|\s*|\s+[–—-]\s+|\s+(?:@|at)\s+/u).map(strip).filter(Boolean);

type Names = { title: string; organization: string };
/** Decides which part is the role or degree and which is the employer or school. Null when that is not clear. */
function names(kind: Kind, parts: string[]): Names | null {
  const [isTitle, isOrg] = kind === "education" ? [DEGREE, SCHOOL] : [ROLE, COMPANY];
  const decide = (candidates: string[]): Names | null => {
    if (candidates.length < 2) return null;
    const titles = candidates.filter((c) => isTitle.test(c) && !(kind === "education" && SCHOOL.test(c)));
    const title = titles.length === 1 ? titles[0]! : titles.find((t) => !isOrg.test(t));
    if (!title || (titles.length > 1 && titles.filter((t) => !isOrg.test(t)).length !== 1)) return null;
    const others = candidates.filter((c) => c !== title);
    const organization = others.find((c) => isOrg.test(c)) ?? (kind === "education" ? undefined : others[0]);
    return organization && title.length <= 200 && organization.length <= 200 ? { title, organization } : null;
  };
  // "Business Analyst Intern, PT Maju Jaya": split on commas only when nothing else separates the two.
  return decide(parts) ?? (parts.length === 1 ? decide([parts[0]!.slice(0, parts[0]!.indexOf(",")), parts[0]!.slice(parts[0]!.indexOf(",") + 1)].map(strip).filter(Boolean)) : null);
}

const withoutDate = (l: Line) => (l.range ? l.text.slice(0, l.range.index) + "\t" + l.text.slice(l.range.index + l.range[0].length) : l.text);

/** Where the other header lines sit around the line that has the dates. */
const LAYOUTS = [[0], [-1, 0], [-2, -1, 0], [0, 1], [-1, 0, 1], [0, 1, 2]];

function readEntries(kind: Kind, lines: Line[], text: string): SuggestedFact[] {
  const dated = lines.flatMap((l, i) => (l.range && !l.bullet && l.text.length <= 200 ? [i] : []));
  if (dated.length === 0) return [];
  const header = (at: number, layout: number[]): Names | null => {
    const used = layout.map((o) => lines[at + o]);
    if (used.some((l, i) => !l || l.bullet || l.text.length > 200 || (layout[i] !== 0 && l.range))) return null;
    const parts = used.flatMap((l) => segments(withoutDate(l!)));
    if (kind === "project") {
      const title = parts[0];
      return title && title.length <= 120 && !/[.]$/.test(title) ? { title, organization: "" } : null;
    }
    return names(kind, parts);
  };
  // Every line above the first date is part of that entry's header, so the first entry shows the layout for the section.
  const above = dated[0]!;
  if (above > 2) return [];
  const layout = LAYOUTS.find((l) => Math.min(...l) === -above && header(dated[0]!, l));
  if (!layout) return [];
  const first = Math.min(...layout);
  const last = Math.max(...layout);

  return dated.flatMap((at, n) => {
    const found = header(at, layout);
    if (!found) return [];
    const next = dated[n + 1];
    const from = at + last + 1;
    const to = next === undefined ? lines.length : next + first;
    const body = lines.slice(from, Math.max(from, to));
    const detail: string[] = [];
    body.forEach((l, i) => {
      const words = l.text.replace(BULLET, "").trim();
      const previous = body[i - 1];
      // A PDF breaks long lines. Without a new bullet, a line that carries on belongs to the one before.
      const wrapped = !l.bullet && previous && !l.blankBefore && (body.some((b) => b.bullet) || /^[\p{Ll}\d(&]/u.test(words));
      if (wrapped && detail.length) detail[detail.length - 1] += ` ${words}`;
      else if (words) detail.push(words);
    });
    const range = lines[at]!.range!;
    const lastLine = body.at(-1) ?? lines[at + last]!;
    return [
      {
        kind,
        ...found,
        startDate: strip(range[1]!),
        endDate: strip(range[2]!),
        detail: detail.join("\n").slice(0, 3000),
        sourceQuote: text.slice(lines[at + first]!.start, lastLine.end).slice(0, 2000),
      },
    ];
  });
}

const NOT_SKILLS = /^(?:languages?|bahasa|interests?|hobbies|minat|hobi|soft skills?)\s*:/i;

function readSkills(lines: Line[]): SuggestedFact[] {
  return lines.flatMap((l) => {
    const line = l.text.replace(BULLET, "");
    if (NOT_SKILLS.test(line) || /[.!?]\s+\p{Lu}/u.test(line)) return [];
    const items = splitSkills(line);
    // Prose is not a list of skills.
    if (items.some((i) => i.replace(/\([^)]*\)/g, "").trim().split(/\s+/).length > 4 || i.length > 60 || i.length < 2)) return [];
    return items.map((title) => ({ kind: "skill" as const, title, organization: "", startDate: "", endDate: "", detail: "", sourceQuote: l.text }));
  });
}

function readSingles(kind: Kind, lines: Line[]): SuggestedFact[] {
  return lines.flatMap((l) => {
    const line = l.text.replace(BULLET, "");
    const date = SINGLE.exec(line);
    // Without a date there is no telling a new award from the rest of the last one.
    if (!date || RANGE.test(line)) return [];
    const parts = segments(line.slice(0, date.index) + "\t" + line.slice(date.index + date[0].length));
    const title = parts[0];
    if (!title || title.length > 160 || parts.length > 2) return [];
    return [{ kind, title, organization: parts[1] ?? "", startDate: "", endDate: strip(date[1]!), detail: "", sourceQuote: l.text }];
  });
}

export const factKey = (f: Pick<FactInput, "kind" | "title" | "organization" | "startDate">) =>
  [f.kind, f.title, f.organization, f.startDate].map((s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\d+#]+/gu, " ").trim()).join("|");

export function factsFromText(text: string): SuggestedFact[] {
  const sections: { kind: Kind | null; lines: Line[] }[] = [];
  let offset = 0;
  let blank = false;
  for (const raw of text.split("\n")) {
    const start = offset + (raw.length - raw.trimStart().length);
    offset += raw.length + 1;
    const trimmed = raw.trim();
    // No CV has a line this long. It is broken text, and slow to search.
    if (!trimmed || trimmed.length > MAX_LINE) {
      blank = true;
      continue;
    }
    const heading = BULLET.test(trimmed) ? undefined : headingOf(trimmed);
    if (heading !== undefined) sections.push({ kind: heading, lines: [] });
    else sections.at(-1)?.lines.push({ text: trimmed, start, end: start + trimmed.length, bullet: BULLET.test(trimmed), range: RANGE.exec(trimmed), blankBefore: blank });
    blank = false;
  }

  const seen = new Set<string>();
  return sections
    .flatMap(({ kind, lines }) => {
      if (!kind) return [];
      if (kind === "skill") return readSkills(lines);
      if (kind === "award" || kind === "certification") return readSingles(kind, lines);
      return readEntries(kind, lines, text);
    })
    .filter((f) => {
      const key = factKey(f);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, 80);
}

